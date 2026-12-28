// Script properties (Project Settings > Script properties):
//   VIEWCODE = the group code that unlocks the whole site
//   CODE     = the scorekeeper code that allows saving scores
// Sheet tabs: State (A1 = scores JSON, B1 = timestamp), Private (A1 = itinerary + names JSON), Log (save history)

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
    if (!req.hasPriv) res.priv = String(sheet_('Private').getRange('A1').getValue() || '');
    return out_(res);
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