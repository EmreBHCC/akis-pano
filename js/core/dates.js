(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.dates = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var DAY = 86400000;
  var MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  var MONTHS_LONG = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }

  function dayIndex(ts) {
    var d = new Date(ts);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
  }
  function startOfDay(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  }
  function endOfDay(ts) {
    var d = new Date(ts);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime();
  }
  function addDays(ts, n) {
    var d = new Date(ts);
    d.setDate(d.getDate() + n);
    return d.getTime();
  }
  function parseDay(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
    if (!m) return NaN;
    var y = +m[1], mo = +m[2], da = +m[3];
    var d = new Date(y, mo - 1, da);
    // Gecersiz takvim gunu (2026-02-31) NaN doner
    if (d.getFullYear() !== y || d.getMonth() !== mo - 1 || d.getDate() !== da) return NaN;
    return d.getTime();
  }
  function toDayString(ts) {
    var d = new Date(ts);
    return pad(d.getFullYear(), 4) + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2);
  }
  function isoWeekKey(ts) {
    var d = new Date(ts);
    var t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
    var dow = (new Date(t).getUTCDay() + 6) % 7; // pazartesi = 0
    var thursday = t - dow * DAY + 3 * DAY;
    var year = new Date(thursday).getUTCFullYear();
    var week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
    return year + '-W' + pad(week, 2);
  }
  function weekStart(ts) {
    var d = new Date(ts);
    var dow = (d.getDay() + 6) % 7;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow).getTime();
  }
  function fmtShort(ts) {
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS_SHORT[d.getMonth()];
  }
  function fmtLong(ts) {
    var d = new Date(ts);
    return d.getDate() + ' ' + MONTHS_LONG[d.getMonth()] + ' ' + d.getFullYear();
  }

  return {
    dayIndex: dayIndex, startOfDay: startOfDay, endOfDay: endOfDay, addDays: addDays,
    parseDay: parseDay, toDayString: toDayString, isoWeekKey: isoWeekKey, weekStart: weekStart,
    fmtShort: fmtShort, fmtLong: fmtLong
  };
});
