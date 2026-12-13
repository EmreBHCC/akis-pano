/* Akış · kart (Akis.ui.card)
 *
 * card.build(card, env) → <article.card data-card-id ...>
 *   env = { board, now, stats }   stats: metrics.cycleStats(ws, boardId, now, 90) (render başına bir kez)
 * Rozet sayıları yalnız Akis.metrics'ten gelir (ageDays, ageLevel, dueRisk); burada hesap yapılmaz.
 *
 * card.actions: kart üzerinde ortak eylemler (pano kısayolları ve detay paneli aynısını kullanır)
 *   toggleBlock(ctx, card), askDelete(ctx, card), archive(ctx, card)
 * card.CLASS_LABELS: hizmet sınıfı adları.
 */
(function (root) {
  var A = root.Akis;
  var ui = A.ui;
  var h = ui.h;
  var fmt = ui.fmt;
  var metrics = A.metrics;

  var CLASS_LABELS = { expedite: 'Acil', fixed: 'Sabit tarih', standard: 'Standart', intangible: 'Ertelenebilir' };
  var LEVEL_HINT = { ok: 'Yaş olağan aralıkta.', warn: 'Geçmiş işlerin ortancasını aştı.', late: 'Geçmiş işlerin çoğundan uzun sürdü; takılmış olabilir.' };
  var RISK_TEXT = { overdue: 'Gecikti', risk: 'Risk' };
  var RISK_HINT = {
    overdue: 'Son tarih geçti.',
    risk: 'Beklenen süreyle bu tarihe yetişmek zor görünüyor.',
    ok: 'Tarih için yeterli süre var.'
  };

  function ageBadge(card, env) {
    if (!metrics.isWip(card, env.board)) return null;
    var age = metrics.ageDays(card, env.board, env.now);
    if (age === null || age === undefined) return null;
    var level = metrics.ageLevel(age, env.stats);
    return h('span.badge.badge--' + level, {
      'data-role': 'age', 'data-value': age, 'data-level': level,
      title: age + ' gündür sürüyor. ' + (LEVEL_HINT[level] || '')
    }, fmt.days(age));
  }

  function dueBadge(card, env) {
    if (!card.due) return null;
    var risk = metrics.dueRisk(card, env.board, env.now, env.stats);
    var cls = 'badge' + (risk === 'overdue' ? ' badge--late' : risk === 'risk' ? ' badge--warn' : '');
    var label = (risk && RISK_TEXT[risk] ? RISK_TEXT[risk] + ' · ' : '') + fmt.day(card.due);
    return h('span', {
      class: cls, 'data-role': 'due', 'data-risk': risk || 'ok',
      title: 'Son tarih ' + fmt.dayLong(card.due) + '. ' + (risk ? RISK_HINT[risk] : '')
    }, label);
  }

  function build(card, env) {
    var blocked = !!card.blocked;
    var cls = 'card' + (card.cls === 'expedite' ? ' card--expedite' : card.cls === 'fixed' ? ' card--fixed' : card.cls === 'intangible' ? ' card--intangible' : '') + (blocked ? ' card--blocked' : '');
    var meta = [];
    var age = ageBadge(card, env);
    if (age) meta.push(age);
    var due = dueBadge(card, env);
    if (due) meta.push(due);
    if (card.cls !== 'standard' && CLASS_LABELS[card.cls]) meta.push(h('span.card__cls', { 'data-role': 'cls' }, CLASS_LABELS[card.cls]));
    var list = card.checklist || [];
    if (list.length) {
      var done = 0;
      for (var i = 0; i < list.length; i++) if (list[i].done) done++;
      meta.push(h('span.card__sub', { 'data-role': 'checklist-count', title: done + ' / ' + list.length + ' alt görev tamam' },
        done + '/' + list.length + ' alt görev'));
    }
    var tags = card.tags || [];
    return h('article', {
      class: cls, tabindex: '0',
      'data-card-id': card.id, 'data-column-id': card.columnId, 'data-cls': card.cls, 'data-blocked': blocked ? 'true' : 'false'
    },
      h('div.card__title', { 'data-role': 'card-title' }, card.title),
      blocked ? h('div.card__flag', { 'data-role': 'blocked-flag', title: 'Engel: ' + card.blocked.reason },
        ui.icon('lock'), h('span.card__flag-text', null, 'Engelli · ' + card.blocked.reason)) : null,
      meta.length ? h('div.card__meta', null, meta) : null,
      tags.length ? h('div.card__tags', null, tags.slice(0, 3).map(function (t) { return h('span.chip', null, t); }),
        tags.length > 3 ? h('span.chip', { title: tags.slice(3).join(', ') }, '+' + (tags.length - 3)) : null) : null);
  }

  var actions = {
    toggleBlock: function (ctx, card) {
      if (card.blocked) {
        ctx.dispatch({ type: 'card/unblock', cardId: card.id }, { success: 'Engel kaldırıldı.' });
        return Promise.resolve();
      }
      return ctx.dialog.blockReason({ title: 'Kartı engelle' }).then(function (reason) {
        if (reason) ctx.dispatch({ type: 'card/block', cardId: card.id, reason: reason }, { success: 'Kart engellendi.' });
      });
    },
    askDelete: function (ctx, card) {
      return ctx.dialog.confirm({
        kind: 'confirm-delete', title: 'Kartı sil',
        text: '"' + card.title + '" silinir. Geri alabilirsin.', confirmLabel: 'Sil', danger: true
      }).then(function (yes) {
        if (yes) ctx.dispatch({ type: 'card/delete', cardId: card.id }, { success: 'Kart silindi.' });
      });
    },
    archive: function (ctx, card) {
      return ctx.dispatch({ type: 'card/archive', cardId: card.id }, { success: 'Kart arşivlendi.' });
    }
  };

  ui.card = { build: build, actions: actions, CLASS_LABELS: CLASS_LABELS };
})(typeof self !== 'undefined' ? self : this);
