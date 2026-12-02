/**
 * Shop-Tracker → Google Sheet (Upsert: eine Zeile pro Tag, Schlüssel = Datum).
 * Einrichtung: siehe README, Abschnitt „Google-Sheet-Sync“.
 * Die PWA sendet POST {rows:[{datum:'2026-12-02', ts:…, …}]} als text/plain.
 */
var SHEET_NAME = 'Tage';
// Startspalten; weitere Spalten (eigene Kategorien/Basics) werden automatisch rechts ergänzt.
var COLUMNS = ['datum', 'ts', 'frei', 'neu', 'vvl', 'dsl', 'kv', 'handy', 'sonst', 'tickets', 'vvlplus',
  'anrufe', 'termine', 'prov_report', 'provision', 'doku', 'zeit', 'kleid', 'rein', 'handyfrei', 'energie', 'notiz'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    var rows = Array.isArray(body.rows) ? body.rows : [];
    var sheet = getSheet_();
    var header = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    rows.forEach(function (r) {
      Object.keys(r || {}).forEach(function (k) {
        if (k !== 'geloescht' && header.indexOf(k) < 0) { header.push(k); sheet.getRange(1, header.length).setValue(k); }
      });
    });
    var data = sheet.getDataRange().getValues();
    var index = {};
    for (var i = 1; i < data.length; i++) index[normDate_(data[i][0])] = i + 1; // 1-basierte Zeilennummer

    var toDelete = [];
    rows.forEach(function (r) {
      if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(r.datum)) return;
      var rowNo = index[r.datum];
      if (rowNo) {
        var oldTs = Number(sheet.getRange(rowNo, 2).getValue()) || 0;
        if (Number(r.ts) < oldTs) return; // älterer Stand – ignorieren
      }
      if (r.geloescht) { if (rowNo) toDelete.push(rowNo); return; }
      var values = [header.map(function (c) { return r[c] === null || r[c] === undefined ? '' : r[c]; })];
      values[0][0] = "'" + r.datum; // als Text speichern, nicht als Datum umwandeln
      if (rowNo) sheet.getRange(rowNo, 1, 1, header.length).setValues(values);
      else { sheet.appendRow(values[0]); index[r.datum] = sheet.getLastRow(); }
    });
    toDelete.sort(function (a, b) { return b - a; }).forEach(function (n) { sheet.deleteRow(n); });
    if (sheet.getLastRow() > 2) sheet.getRange(2, 1, sheet.getLastRow() - 1, header.length).sort(1);
    return json_({ ok: true, count: rows.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return json_({ ok: true, app: 'shop-tracker-sync' }); }

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) { sheet.appendRow(COLUMNS); sheet.setFrozenRows(1); }
  return sheet;
}
function normDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v).replace(/^'/, '');
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
