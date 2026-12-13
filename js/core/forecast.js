(function (root, factory) {
  var dep = function (name, file) {
    return (typeof module === 'object' && module.exports) ? require(file) : root.Akis[name];
  };
  var mod = factory(dep);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.Akis = root.Akis || {}; root.Akis.forecast = mod; }
})(typeof self !== 'undefined' ? self : this, function (dep) {
  var metrics = dep('metrics', './metrics.js');

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function whenDone(samples, n, opts) {
    var o = opts || {};
    var runs = o.runs != null ? o.runs : 10000;
    var seed = o.seed != null ? o.seed : 42;
    var maxDays = o.maxDays != null ? o.maxDays : 3650;
    if (!Array.isArray(samples)) return null;
    var sum = 0, i;
    for (i = 0; i < samples.length; i++) sum += samples[i];
    if (!(sum >= 3)) return null;
    var rng = mulberry32(seed);
    var result = new Array(runs);
    for (var r = 0; r < runs; r++) {
      var days = 0, done = 0;
      while (done < n && days < maxDays) {
        done += samples[Math.floor(rng() * samples.length)];
        days++;
      }
      result[r] = days;
    }
    return { p50: metrics.percentile(result, 50), p85: metrics.percentile(result, 85), p95: metrics.percentile(result, 95) };
  }

  return { mulberry32: mulberry32, whenDone: whenDone };
});
