// Script properties (Project Settings > Script properties):
//   VIEWCODE = the group code that unlocks the whole site
//   CODE     = the scorekeeper code that allows saving scores
// Sheet tabs: State (A1 = scores JSON, B1 = timestamp), Private (A1 = itinerary + names JSON), Log (save history),
//   Votes (A = poll|voter, B = option, C = time; created automatically)

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function same_(given, propName) {
  var want = String(PropertiesService.getScriptProperties().getProperty(propName) || '').trim().toLowerCase();
  return !!want && String(given || '').trim().toLowerCase() === want;
}

// Poll votes: one row per poll and voter (device id). Returns counts like {monkey:{CL:2,BB:1}}.
function tally_() {
  var sh = sheet_('Votes'), n = sh.getLastRow(), t = {};
  if (n < 2) return t;
  sh.getRange(2, 1, n - 1, 2).getValues().forEach(function (r) {
    var poll = String(r[0]).split('|')[0], opt = String(r[1]);
    if (!poll || !opt) return;
    t[poll] = t[poll] || {};
    t[poll][opt] = (t[poll][opt] || 0) + 1;
  });
  return t;
}

// Nothing is served on GET. Everything goes through POST with the group code.
function doGet(e) {
  return out_({ ok: false, error: 'use_post' });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: 'bad_request' });
  }

  // Everything needs the group code
  if (!same_(req.view, 'VIEWCODE')) return out_({ ok: false, error: 'bad_view' });

  // Read: scores, plus the private data on first load
  if (req.action === 'read') {
    var v = sheet_('State').getRange('A1:B1').getValues()[0];
    var res = { ok: true, json: v[0] || '', at: Number(v[1]) || 0 };
    res.votes = tally_();
    if (!req.hasPriv) res.priv = String(sheet_('Private').getRange('A1').getValue() || '');
    return out_(res);
  }

  // Vote: group code only. A voter can change their pick, and the old one is replaced.
  if (req.action === 'vote') {
    var poll = String(req.poll || ''), voter = String(req.voter || ''), opt = String(req.option || '');
    if (!/^[\w-]{1,40}$/.test(poll) || !/^[\w-]{1,64}$/.test(voter) || !/^[\w -]{1,40}$/.test(opt)) {
      return out_({ ok: false, error: 'bad_payload' });
    }
    var vlock = LockService.getScriptLock();
    vlock.waitLock(10000);
    try {
      var vs = sheet_('Votes');
      if (vs.getLastRow() === 0) vs.appendRow(['key', 'option', 'at']);
      var key = poll + '|' + voter, n = vs.getLastRow(), row = -1;
      var keys = n > 1 ? vs.getRange(2, 1, n - 1, 1).getValues() : [];
      for (var i = 0; i < keys.length; i++) {
        if (keys[i][0] === key) { row = i + 2; break; }
      }
      if (row < 0) {
        if (n > 5000) return out_({ ok: false, error: 'too_many' });
        vs.appendRow([key, opt, new Date()]);
      } else {
        vs.getRange(row, 2, 1, 2).setValues([[opt, new Date()]]);
      }
      return out_({ ok: true, votes: tally_() });
    } catch (errv) {
      return out_({ ok: false, error: String(errv) });
    } finally {
      vlock.releaseLock();
    }
  }

  // Check and save also need the scorekeeper code
  if (!same_(req.code, 'CODE')) return out_({ ok: false, error: 'bad_code' });
  if (req.action === 'check') return out_({ ok: true });

  if (req.action === 'save') {
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (typeof req.json !== 'string' || req.json.length > 40000) {
        return out_({ ok: false, error: 'bad_payload' });
      }
      JSON.parse(req.json); // reject anything that isn't valid JSON
      var at = Date.now();
      sheet_('State').getRange('A1:B1').setValues([[req.json, at]]);
      sheet_('Log').appendRow([new Date(), req.json]); // history, so a bad save can be rolled back
      return out_({ ok: true, at: at });
    } catch (err2) {
      return out_({ ok: false, error: String(err2) });
    } finally {
      lock.releaseLock();
    }
  }
  return out_({ ok: false, error: 'bad_action' });
}