/* Hub Gesconnect — tableau de bord de suivi et de décision des 12 apps.
   Les chiffres viennent du résumé que chaque app envoie toutes les heures (table hub_dernier).
   Démonstration : /hub?demo affiche des chiffres fictifs, sans connexion. */
(function () {
  'use strict';

  var VERT = '#3DD68C', OR = '#F5B547', ROUGE = '#FF7A7A', GRIS = '#8E9BB0', BLEU = '#4FA3FF';
  var MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  var JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  var RETARD_H = 3; // au-delà, une app est considérée comme « n'envoie plus »
  var DEMO = /[?&]demo\b/.test(location.search);

  var sb = null, etat = { apps: [], derniers: {}, reglages: {}, periode: 12, ouverts: {} };

  // ------------------------------------------------------------------ outils
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function n(v) { v = Number(v); return isFinite(v) ? v : 0; }
  function somme(list, f) { return list.reduce(function (a, x) { return a + n(f(x)); }, 0); }
  function entier(v) { return Math.round(n(v)).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' '); }
  function F(v) { return entier(v) + ' F'; }
  function court(v) {
    v = n(v);
    if (Math.abs(v) >= 1e6) return (v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' M F';
    if (Math.abs(v) >= 1e4) return Math.round(v / 1e3).toLocaleString('fr-FR') + ' k F';
    return F(v);
  }
  function pct(a, b) { return b > 0 ? Math.round(100 * a / b) : null; }
  function pluriel(k, un, plus) { return k + ' ' + (k > 1 ? plus : un); }
  function g(o, chemin) { return chemin.split('.').reduce(function (x, k) { return x == null ? null : x[k]; }, o); }
  function depuis(date) {
    var min = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000));
    if (min < 1) return "à l'instant";
    if (min < 60) return 'il y a ' + min + ' min';
    var h = Math.round(min / 60);
    if (h < 48) return 'il y a ' + h + ' h';
    return 'il y a ' + Math.round(h / 24) + ' jours';
  }
  function reduit() { return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function compter(el, cible, format) {
    if (!el) return;
    if (reduit()) { el.textContent = format(cible); return; }
    var t0 = performance.now(), d = 900;
    function pas(t) {
      var k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 3);
      el.textContent = format(cible * e);
      if (k < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  function spark(vals, l, h) {
    l = l || 100; h = h || 34;
    if (!vals.length) return '';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), r = mx - mn || 1;
    return vals.map(function (v, i) {
      var x = 4 + i * ((l - 8) / Math.max(1, vals.length - 1)), y = h - 4 - (v - mn) / r * (h - 8);
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
  }
  function montrer(ecran) {
    ['ecran-chargement', 'ecran-connexion', 'ecran-hub'].forEach(function (id) { $(id).hidden = id !== ecran; });
  }

  // ------------------------------------------------------------------ calculs
  function appsAvecResume() {
    return etat.apps.map(function (a) {
      var d = etat.derniers[a.code];
      var r = d ? d.resume : null;
      var age = d ? (Date.now() - new Date(d.recu_le).getTime()) / 3600000 : null;
      return { a: a, r: r, recu: d ? d.recu_le : null, retard: d ? age > RETARD_H : false, absent: !d, age: age };
    });
  }

  function serieTotale(liste, nb) {
    var cles = {}, aujourdhui = new Date();
    for (var i = nb - 1; i >= 0; i--) {
      var m = new Date(aujourdhui.getFullYear(), aujourdhui.getMonth() - i, 1);
      cles[m.getFullYear() + '-' + String(m.getMonth() + 1).padStart(2, '0')] = { revenus: 0, payants: 0, nouveaux: 0, m: m };
    }
    liste.forEach(function (x) {
      (g(x.r, 'revenus.serie') || []).forEach(function (p) {
        var c = cles[p.mois];
        if (c) { c.revenus += n(p.revenus); c.payants += n(p.payants); c.nouveaux += n(p.nouveaux); }
      });
    });
    return Object.keys(cles).sort().map(function (k) { return cles[k]; });
  }

  function noteApp(x) {
    if (x.absent) return { score: null, etat: 'En attente du premier envoi', couleur: GRIS };
    var s = 100, raisons = [];
    if (x.retard) { s -= 40; raisons.push("N'envoie plus depuis " + Math.round(x.age) + ' h'); }
    var e = n(g(x.r, 'qualite.erreurs_24h'));
    if (e > 0) { s -= Math.min(30, e * 5); raisons.push(pluriel(e, 'erreur', 'erreurs') + ' en 24 h'); }
    var ech = n(g(x.r, 'risques.echus_30j'));
    if (ech > 0) { s -= 15 * Math.min(2, ech); raisons.push(pluriel(ech, 'abonnement échu', 'abonnements échus')); }
    var conf = n(g(x.r, 'revenus.a_confirmer_nb'));
    if (conf > 0) raisons.push(pluriel(conf, 'paiement', 'paiements') + ' à confirmer');
    s = Math.max(0, s);
    if (!raisons.length && n(g(x.r, 'clients.payants')) === 0 && n(g(x.r, 'essais.en_cours')) === 0) return { score: s, etat: 'Pas encore de client', couleur: GRIS };
    return { score: s, etat: raisons[0] || 'Tout va bien', couleur: raisons.length ? (s < 70 ? ROUGE : OR) : VERT };
  }

  var TYPES = {
    paiement: { titre: function (k) { return pluriel(k, 'paiement à confirmer', 'paiements à confirmer'); }, impact: 'à encaisser', action: 'Confirmer', couleur: OR, ordre: 1 },
    essai: { titre: function (k) { return pluriel(k, 'essai finit', 'essais finissent') + ' cette semaine'; }, impact: 'par mois en jeu', action: 'Relancer', couleur: VERT, ordre: 2 },
    echu: { titre: function (k) { return pluriel(k, 'abonnement échu', 'abonnements échus') + ' à récupérer'; }, impact: 'par mois à récupérer', action: 'Appeler', couleur: ROUGE, ordre: 3 },
    erreur: { titre: function (k) { return pluriel(k, 'app a', 'apps ont') + ' des erreurs'; }, impact: 'à corriger', action: 'Voir', couleur: ROUGE, ordre: 4 },
    retard: { titre: function (k) { return pluriel(k, "app n'envoie", "apps n'envoient") + ' plus son résumé'; }, impact: 'à vérifier', action: 'Vérifier', couleur: GRIS, ordre: 5 },
    demande: { titre: function (k) { return pluriel(k, 'demande', 'demandes') + ' en attente'; }, impact: 'possible', action: 'Répondre', couleur: BLEU, ordre: 6 }
  };

  function decisions(liste) {
    var groupes = {};
    function ajouter(type, x, item) {
      if (!TYPES[type]) type = 'demande';
      (groupes[type] = groupes[type] || []).push({ app: x.a, detail: item.detail || item.titre || '', titre: item.titre || '', montant: item.montant });
    }
    liste.forEach(function (x) {
      if (x.absent) return;
      if (x.retard) ajouter('retard', x, { detail: 'Dernier envoi ' + depuis(x.recu) });
      (g(x.r, 'a_decider') || []).forEach(function (it) { ajouter(it.type, x, it); });
      var e = n(g(x.r, 'qualite.erreurs_24h'));
      if (e > 0) ajouter('erreur', x, { detail: pluriel(e, 'erreur signalée', 'erreurs signalées') + ' en 24 h' });
    });
    return Object.keys(groupes).map(function (t) {
      var items = groupes[t];
      var total = somme(items, function (i) { return i.montant; });
      var apps = {};
      items.forEach(function (i) { apps[i.app.nom] = (apps[i.app.nom] || 0) + 1; });
      var detail = Object.keys(apps).map(function (k) { return apps[k] > 1 ? k + ' (' + apps[k] + ')' : k; }).join(', ');
      return { type: t, def: TYPES[t], items: items, total: total, detail: detail };
    }).sort(function (a, b) {
      if (a.type === 'paiement' && b.type !== 'paiement') return -1;
      if (b.type === 'paiement' && a.type !== 'paiement') return 1;
      return (b.total - a.total) || (a.def.ordre - b.def.ordre);
    });
  }

  // ------------------------------------------------------------------ affichage
  function afficher() {
    var liste = appsAvecResume();
    var recus = liste.filter(function (x) { return !x.absent; });
    var R = function (chemin) { return somme(recus, function (x) { return g(x.r, chemin); }); };

    // En-tête
    var h = new Date().getHours();
    $('titre').textContent = (h < 18 ? 'Bonjour' : 'Bonsoir') + ', voici l\u2019état de vos ' + etat.apps.length + ' apps';
    var dernier = recus.reduce(function (m, x) { return !m || x.recu > m ? x.recu : m; }, null);
    var enRetard = liste.filter(function (x) { return x.retard || x.absent; }).length;
    var jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('maj').textContent = (dernier ? 'Mis à jour ' + depuis(dernier) : 'Aucun résumé reçu pour l\u2019instant') + ' · ' + jour;
    document.querySelector('.direct .pulse').classList.toggle('retard', !dernier || enRetard > 0);
    $('badge-demo').hidden = !DEMO;

    // Revenus
    var mois = R('revenus.mois'), prec = R('revenus.mois_prec');
    compter($('rev-mois'), mois, F);
    var tend = $('rev-tendance');
    if (prec > 0) {
      var p = Math.round(100 * (mois - prec) / prec);
      tend.textContent = (p > 0 ? '▲ ' : p < 0 ? '▼ ' : '= ') + Math.abs(p) + ' %';
      tend.className = 'pilule ' + (p > 0 ? 'haut' : p < 0 ? 'bas' : 'neutre');
      tend.title = 'Par rapport au mois dernier à la même date ou en entier';
    } else { tend.textContent = mois > 0 ? 'nouveau' : ''; tend.className = 'pilule ' + (mois > 0 ? 'haut' : ''); }
    $('rev-prec').textContent = F(prec);
    $('rev-confirmer').textContent = F(R('revenus.a_confirmer_montant'));
    $('rev-mrr').textContent = court(R('revenus.mrr')) + ' / mois';
    var serie = serieTotale(recus, 12);
    graphRevenus(serie.slice(12 - etat.periode));

    // Prévision : rythme moyen des 3 derniers mois complets, jamais en dessous des abonnements récurrents
    var vals = serie.map(function (s) { return s.revenus; });
    var c3 = vals.slice(-4, -1), hausse = c3.length === 3 ? (c3[2] - c3[0]) / 2 : 0;
    var prevision = Math.max(R('revenus.mrr'), Math.round((vals[vals.length - 2] || 0) + hausse * 2));
    var suivant = MOIS[(new Date().getMonth() + 1) % 12];
    var dejaRevenus = vals.some(function (v) { return v > 0; });
    $('rev-prevision').innerHTML = prevision > 0
      ? 'Prévision pour ' + esc(suivant) + ' : <strong style="color:#E8ECF3">' + F(prevision) + '</strong> si le rythme continue'
      : dejaRevenus ? 'Pas encore assez de mois réguliers pour une prévision fiable.' : 'Les revenus apparaîtront ici dès le premier paiement.';

    // Objectif du mois
    var obj = n(etat.reglages.objectif_mois);
    var maintenant = new Date(), fin = new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 0);
    var restants = fin.getDate() - maintenant.getDate() + 1;
    jauge(obj > 0 ? Math.min(100, Math.round(100 * mois / obj)) : 0);
    $('obj-texte').textContent = F(mois) + ' sur ' + F(obj);
    $('obj-manque').textContent = obj <= 0 ? 'Fixez un objectif dans les réglages' : mois >= obj ? 'Objectif atteint, bravo !' : 'Il manque ' + F(obj - mois) + ' en ' + pluriel(restants, 'jour', 'jours');

    // Objectif de l'année (barre latérale)
    var oa = n(etat.reglages.objectif_annee), an = R('revenus.annee');
    $('oa-objectif').textContent = court(oa);
    $('oa-barre').style.width = (oa > 0 ? Math.min(100, 100 * an / oa) : 0) + '%';
    $('oa-texte').textContent = court(an) + ' atteints · ' + (pct(an, oa) || 0) + ' %';

    // Indicateurs
    var payants = R('clients.payants'), essais = R('essais.en_cours'), fin7 = R('essais.finissent_7j');
    var term = R('essais.termines_90j'), conv = R('essais.convertis_90j'), echus = R('risques.echus_30j');
    var nouveauxPayants = serie.length > 1 ? serie[serie.length - 1].payants - serie[serie.length - 2].payants : 0;
    var kpis = [
      { l: 'Abonnements payants', v: payants, f: entier, note: nouveauxPayants > 0 ? '▲ ' + nouveauxPayants + ' ce mois' : nouveauxPayants < 0 ? '▼ ' + (-nouveauxPayants) + ' ce mois' : 'stable ce mois', c: nouveauxPayants < 0 ? ROUGE : VERT, s: serie.map(function (s) { return s.payants; }).slice(-6) },
      { l: 'Essais en cours', v: essais, f: entier, note: fin7 > 0 ? pluriel(fin7, 'finit', 'finissent') + ' cette semaine' : 'aucun ne finit cette semaine', c: fin7 > 0 ? OR : GRIS, s: serie.map(function (s) { return s.nouveaux; }).slice(-6) },
      { l: 'Essai → abonnement', v: pct(conv, term), f: function (v) { return term > 0 ? Math.round(v) + ' %' : '—'; }, note: term > 0 ? conv + ' sur ' + term + ' essais terminés (90 j)' : 'pas encore d\u2019essai terminé', c: term > 0 && pct(conv, term) >= 25 ? VERT : OR, s: [] },
      { l: 'Abonnements échus', v: echus, f: entier, note: echus > 0 ? 'ces 30 jours : à relancer' : 'aucun ces 30 jours', c: echus > 0 ? ROUGE : VERT, s: [] }
    ];
    $('kpis').innerHTML = kpis.map(function (k, i) {
      return '<div class="carte kpi" style="animation-delay:' + (0.04 * (i + 1)).toFixed(2) + 's"><span class="doux2 petit" style="color:var(--doux2)">' + esc(k.l) + '</span>' +
        '<div class="kpi-bas"><span class="kpi-valeur" data-kpi="' + i + '">' + esc(k.f(0)) + '</span>' +
        (k.s.length > 1 ? '<svg viewBox="0 0 100 34" aria-hidden="true"><path class="line" d="' + spark(k.s) + '" fill="none" stroke="' + k.c + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') +
        '</div><span class="petit gras" style="color:' + k.c + '">' + esc(k.note) + '</span></div>';
    }).join('');
    kpis.forEach(function (k, i) { compter(document.querySelector('[data-kpi="' + i + '"]'), n(k.v), k.f); });

    afficherDecisions(liste);
    afficherDonut(recus, mois);
    afficherEntonnoir(recus);
    afficherChaleur(liste);
    afficherApps(liste);
    afficherQualite(liste, recus);
    afficherReglages(liste);
  }

  function graphRevenus(serie) {
    var W = 640, H = 210, bas = 180, haut = 22;
    var vals = serie.map(function (s) { return s.revenus; });
    var mx = Math.max.apply(null, vals.concat([1]));
    var pas = (W - 60) / Math.max(1, serie.length);
    var X = function (i) { return 30 + i * pas; }, Y = function (v) { return bas - v / (mx * 1.12) * (bas - haut); };
    var ligne = vals.map(function (v, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); }).join(' ');
    var aire = ligne + ' L' + X(vals.length - 1).toFixed(1) + ' ' + bas + ' L' + X(0).toFixed(1) + ' ' + bas + ' Z';
    var der = vals.length - 1;
    var etiquettes = serie.map(function (s, i) {
      return '<text x="' + X(i).toFixed(1) + '" y="204" text-anchor="middle" font-size="11" fill="#8E9BB0" font-family="DM, sans-serif">' + MOIS[s.m.getMonth()] + '</text>';
    }).join('');
    var points = vals.map(function (v, i) {
      return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(v).toFixed(1) + '" r="9" fill="transparent"><title>' + MOIS[serie[i].m.getMonth()] + ' ' + serie[i].m.getFullYear() + ' : ' + F(v) + '</title></circle>';
    }).join('');
    var lib = 'Revenus mensuels sur ' + serie.length + ' mois, de ' + F(vals[0]) + ' à ' + F(vals[der]);
    $('graph-revenus').innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(lib) + '">' +
      '<defs><linearGradient id="remplir" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F5A524" stop-opacity=".45"/><stop offset="1" stop-color="#F5A524" stop-opacity="0"/></linearGradient></defs>' +
      '<line x1="20" y1="' + (haut + 30) + '" x2="630" y2="' + (haut + 30) + '" stroke="rgba(255,255,255,.06)"/>' +
      '<line x1="20" y1="' + ((haut + bas) / 2 + 15) + '" x2="630" y2="' + ((haut + bas) / 2 + 15) + '" stroke="rgba(255,255,255,.06)"/>' +
      '<line x1="20" y1="' + bas + '" x2="630" y2="' + bas + '" stroke="rgba(255,255,255,.08)"/>' +
      '<path class="sweep" d="' + aire + '" fill="url(#remplir)"/>' +
      '<path class="line" d="' + ligne + '" fill="none" stroke="#F5A524" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="' + X(der).toFixed(1) + '" cy="' + Y(vals[der]).toFixed(1) + '" r="6" fill="#F5A524" stroke="#111A2C" stroke-width="3"/>' +
      '<text x="' + Math.min(600, X(der)).toFixed(1) + '" y="' + Math.max(14, Y(vals[der]) - 14).toFixed(1) + '" text-anchor="end" font-size="12" font-weight="700" fill="#fff" font-family="Jakarta, sans-serif">' + court(vals[der]) + '</text>' +
      etiquettes + points + '</svg>';
  }

  function jauge(p) {
    var off = (283 * (1 - p / 100)).toFixed(1);
    var c = p >= 100 ? VERT : '#F5A524';
    $('jauge').innerHTML = '<svg viewBox="0 0 220 130" role="img" aria-label="' + p + ' % de l\u2019objectif du mois atteint">' +
      '<path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="16" stroke-linecap="round"/>' +
      '<path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="' + c + '" stroke-width="16" stroke-linecap="round" stroke-dasharray="283" stroke-dashoffset="' + off + '" style="animation:gauge 1.4s cubic-bezier(.2,.8,.2,1) both"/>' +
      '<text x="110" y="100" text-anchor="middle" font-size="36" font-weight="800" fill="#fff" font-family="Jakarta, sans-serif">' + p + ' %</text></svg>';
  }

  function afficherDecisions(liste) {
    var groupes = decisions(liste);
    var nb = groupes.reduce(function (a, gr) { return a + gr.items.length; }, 0);
    $('nav-nb-decider').hidden = nb === 0;
    $('nav-nb-decider').textContent = nb;
    if (!groupes.length) {
      $('liste-decider').innerHTML = '<div class="vide">Rien d\u2019urgent : aucun paiement à confirmer, aucun essai qui finit, aucune erreur.</div>';
      return;
    }
    $('liste-decider').innerHTML = groupes.map(function (gr, i) {
      var d = gr.def, ouvert = !!etat.ouverts[gr.type];
      var impact = gr.total > 0 ? (gr.type === 'essai' || gr.type === 'echu' ? '≈ ' : '') + F(gr.total) : pluriel(new Set(gr.items.map(function (it) { return it.app.code; })).size, 'app', 'apps');
      var teinte = d.couleur + '26';
      var html = '<button type="button" class="ligne-dec' + (i === 0 ? ' chaud' : '') + '" data-groupe="' + gr.type + '" aria-expanded="' + ouvert + '" style="animation-delay:' + (0.05 * i).toFixed(2) + 's">' +
        '<span class="rang" style="background:' + teinte + ';color:' + d.couleur + '">' + (i + 1) + '</span>' +
        '<span class="dec-texte"><strong>' + esc(d.titre(gr.items.length)) + '</strong><span class="doux petit">' + esc(gr.detail) + '</span></span>' +
        '<span class="dec-impact"><strong style="color:' + d.couleur + '">' + esc(impact) + '</strong><span class="doux" style="font-size:12px">' + esc(gr.total > 0 ? d.impact : 'concernée' + (impact.indexOf('apps') > -1 ? 's' : '')) + '</span></span>' +
        '<span class="btn' + (i === 0 ? ' chaud' : '') + '">' + (ouvert ? 'Fermer' : esc(d.action)) + '</span></button>';
      if (ouvert) {
        html += '<div class="dec-detail">' + gr.items.map(function (it) {
          return '<div class="dec-item"><span class="point" style="background:' + esc(it.app.couleur) + '"></span>' +
            '<span class="txt"><b>' + esc(it.app.nom) + '</b> · ' + esc(it.titre && it.titre !== it.detail ? it.titre + ' · ' : '') + esc(it.detail) + '</span>' +
            (n(it.montant) > 0 ? '<b class="or">' + F(it.montant) + '</b>' : '') +
            '<a class="btn" href="' + esc(it.app.console || it.app.site || '#') + '" target="_blank" rel="noopener">Ouvrir la console</a></div>';
        }).join('') + '</div>';
      }
      return html;
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-groupe]'), function (b) {
      b.addEventListener('click', function () { var t = b.getAttribute('data-groupe'); etat.ouverts[t] = !etat.ouverts[t]; afficherDecisions(appsAvecResume()); });
    });
  }

  function afficherDonut(recus, totalMois) {
    var base = 'revenus.mois', total = totalMois, titre = 'ce mois';
    if (total <= 0) { base = 'revenus.mrr'; total = somme(recus, function (x) { return g(x.r, 'revenus.mrr'); }); titre = 'récurrent'; }
    if (total <= 0) {
      $('donut').innerHTML = '<p class="doux centre" style="margin:30px 0">Pas encore de revenus ce mois.</p>';
      $('donut-legende').innerHTML = '';
      return;
    }
    var parts = recus.map(function (x) { return { nom: x.a.nom, c: x.a.couleur, v: n(g(x.r, base)) }; })
      .filter(function (p) { return p.v > 0; }).sort(function (a, b) { return b.v - a.v; });
    if (parts.length > 6) {
      var reste = parts.slice(5);
      parts = parts.slice(0, 5).concat([{ nom: 'Les ' + reste.length + ' autres', c: GRIS, v: somme(reste, function (p) { return p.v; }) }]);
    }
    var C = 2 * Math.PI * 70, acc = 0;
    var arcs = parts.map(function (p) {
      var part = p.v / total, len = Math.max(0, C * part - (parts.length > 1 ? 3 : 0));
      var s = '<circle class="sweep" cx="100" cy="100" r="70" fill="none" stroke="' + esc(p.c) + '" stroke-width="26" stroke-dasharray="' + len.toFixed(1) + ' ' + (C - len).toFixed(1) + '" stroke-dashoffset="' + (-C * acc).toFixed(1) + '" transform="rotate(-90 100 100)"><title>' + esc(p.nom) + ' : ' + F(p.v) + '</title></circle>';
      acc += part;
      return s;
    }).join('');
    var lib = 'Part des revenus ' + titre + ' : ' + parts.map(function (p) { return p.nom + ' ' + Math.round(100 * p.v / total) + ' %'; }).join(', ');
    $('donut').innerHTML = '<svg viewBox="0 0 200 200" role="img" aria-label="' + esc(lib) + '"><circle cx="100" cy="100" r="70" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="26"/>' + arcs +
      '<text x="100" y="96" text-anchor="middle" font-size="13" fill="#8E9BB0" font-family="DM, sans-serif">' + esc(titre) + '</text>' +
      '<text x="100" y="118" text-anchor="middle" font-size="20" font-weight="800" fill="#fff" font-family="Jakarta, sans-serif">' + esc(court(total)) + '</text></svg>';
    $('donut-legende').innerHTML = parts.map(function (p) {
      return '<div><i style="background:' + esc(p.c) + '"></i><span>' + esc(p.nom) + '</span><b>' + Math.round(100 * p.v / total) + ' %</b></div>';
    }).join('');
  }

  function afficherEntonnoir(recus) {
    var etapes = [
      { cle: 'demos_90j', l: 'Démos ouvertes', c: BLEU },
      { cle: 'comptes_90j', l: 'Comptes créés', c: '#7C9CFF' },
      { cle: 'actifs_90j', l: 'Essais vraiment utilisés (3 jours ou plus)', c: '#B48CFF' },
      { cle: 'abonnes_90j', l: 'Abonnements', c: '#F5A524' }
    ].map(function (e) {
      var avec = recus.filter(function (x) { return g(x.r, 'entonnoir.' + e.cle) != null; });
      e.v = somme(avec, function (x) { return g(x.r, 'entonnoir.' + e.cle); });
      e.couverture = avec.length;
      return e;
    });
    var mx = Math.max.apply(null, etapes.map(function (e) { return e.v; }).concat([1]));
    $('liste-entonnoir').innerHTML = etapes.map(function (e, i) {
      var prec = i > 0 ? etapes[i - 1].v : 0;
      var taux = i > 0 && prec > 0 ? ' · ' + Math.round(100 * e.v / prec) + ' %' : '';
      var cov = e.couverture < recus.length ? ' (' + e.couverture + ' apps)' : '';
      return '<div class="etape"><div class="etape-tete"><span>' + esc(e.l + cov) + '</span><b>' + entier(e.v) + ' <span class="doux" style="font-weight:500">' + taux + '</span></b></div>' +
        '<div class="barre-fond"><div class="hbar" style="width:' + Math.max(e.v > 0 ? 2 : 0, 100 * e.v / mx).toFixed(1) + '%;background:' + e.c + ';animation-delay:' + (0.1 * i).toFixed(1) + 's"></div></div></div>';
    }).join('');
    // Le plus gros écart entre deux étapes
    var pire = null;
    for (var i = 1; i < etapes.length; i++) {
      if (etapes[i - 1].v >= 3) {
        var t = etapes[i].v / etapes[i - 1].v;
        if (!pire || t < pire.t) pire = { t: t, i: i };
      }
    }
    var conseils = {
      1: 'beaucoup de démos ne créent pas de compte. Piste : un bouton « Garder ma démo » à la fin de la visite.',
      2: 'des comptes créés ne servent presque pas. Piste : appeler ou écrire sur WhatsApp le 2e jour.',
      3: 'des essais utilisés ne passent pas à l\u2019abonnement. Piste : proposer le paiement Wave 3 jours avant la fin.'
    };
    $('entonnoir-conseil').textContent = pire ? 'Le plus gros écart : ' + Math.round(100 - 100 * pire.t) + ' % perdus à l\u2019étape « ' + etapes[pire.i].l.split(' (')[0] + ' » — ' + conseils[pire.i] : '';
  }

  function afficherChaleur(liste) {
    var avec = liste.filter(function (x) { return (g(x.r, 'usage.jours') || []).length; });
    if (!avec.length) { $('grille-chaleur').innerHTML = '<p class="doux">Aucune donnée d\u2019usage reçue pour l\u2019instant.</p>'; return; }
    var jours = g(avec[0].r, 'usage.jours').map(function (j) { return j.jour; });
    var niveaux = ['rgba(245,165,36,.06)', 'rgba(245,165,36,.2)', 'rgba(245,165,36,.42)', 'rgba(245,165,36,.72)', '#F5A524'];
    var tete = '<div class="l-chaleur tete"><span></span>' + jours.map(function (j) { return '<span>' + JOURS[new Date(j + 'T12:00:00').getDay()] + '</span>'; }).join('') + '</div>';
    var lignes = liste.map(function (x, li) {
      var js = g(x.r, 'usage.jours') || [];
      var parJour = {}; js.forEach(function (j) { parJour[j.jour] = n(j.actifs); });
      var mx = Math.max.apply(null, jours.map(function (j) { return parJour[j] || 0; }).concat([0]));
      return '<div class="l-chaleur"><span class="nom"><span class="point" style="background:' + esc(x.a.couleur) + '"></span>' + esc(x.a.nom) + '</span>' +
        jours.map(function (j, ci) {
          var v = parJour[j], niv = v == null ? null : (mx > 0 ? Math.ceil(4 * v / mx) : 0);
          return '<span class="case" title="' + esc(x.a.nom + ' · ' + j + ' : ' + (v == null ? 'pas de donnée' : pluriel(v, 'client actif', 'clients actifs'))) + '" style="background:' + (niv == null ? 'rgba(255,255,255,.03)' : niveaux[niv]) + ';animation-delay:' + (0.02 * (li + ci)).toFixed(2) + 's"></span>';
        }).join('') + '</div>';
    }).join('');
    $('grille-chaleur').innerHTML = tete + lignes;
  }

  function afficherApps(liste) {
    var ringC = 2 * Math.PI * 19;
    $('grille-apps').innerHTML = liste.map(function (x, i) {
      var note = noteApp(x), r = x.r;
      var mois = n(g(r, 'revenus.mois')), prec = n(g(r, 'revenus.mois_prec'));
      var ecart = prec > 0 ? Math.round(100 * (mois - prec) / prec) : 0;
      var tend = x.absent ? '' : prec > 0 ? (ecart === 0 ? '=' : (ecart > 0 ? '▲ ' : '▼ ') + Math.abs(ecart) + ' %') : mois > 0 ? 'nouveau' : '—';
      var tc = tend.charAt(0) === '▲' || tend === 'nouveau' ? VERT : tend.charAt(0) === '▼' ? ROUGE : GRIS;
      var sc = note.score == null ? GRIS : note.score >= 85 ? VERT : note.score >= 70 ? OR : ROUGE;
      var payants = n(g(r, 'clients.payants')), essais = n(g(r, 'essais.en_cours')), total = n(g(r, 'clients.total'));
      var clients = x.absent ? 'Pas encore relié au Hub' : payants || essais ? pluriel(payants, 'payant', 'payants') + ' · ' + pluriel(essais, 'essai', 'essais') : pluriel(total, 'compte', 'comptes');
      var sp = (g(r, 'revenus.serie') || []).slice(-6).map(function (s) { return n(s.revenus); });
      return '<a class="carte carte-app" href="' + esc(x.a.console || x.a.site || '#') + '" target="_blank" rel="noopener" style="animation-delay:' + (0.04 * i).toFixed(2) + 's">' +
        '<div class="app-haut"><svg viewBox="0 0 48 48" role="img" aria-label="Note de santé ' + (note.score == null ? 'inconnue' : note.score + ' sur 100') + '">' +
        '<circle cx="24" cy="24" r="19" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="5"/>' +
        (note.score == null ? '' : '<circle class="sweep" cx="24" cy="24" r="19" fill="none" stroke="' + sc + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + (ringC * note.score / 100).toFixed(1) + ' ' + ringC.toFixed(1) + '" transform="rotate(-90 24 24)"/>') +
        '<text x="24" y="28.5" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" font-family="Jakarta, sans-serif">' + (note.score == null ? '—' : note.score) + '</text></svg>' +
        '<div class="app-nom"><strong><span class="point" style="background:' + esc(x.a.couleur) + '"></span>' + esc(x.a.nom) + '</strong><span style="color:' + note.couleur + '">' + esc(note.etat) + '</span></div>' +
        '<span class="petit gras" style="color:' + tc + '">' + esc(tend) + '</span></div>' +
        '<div class="app-bas"><div><strong>' + (x.absent ? '—' : F(mois)) + '</strong><span class="doux petit">' + esc(clients) + '</span></div>' +
        (sp.length > 1 && Math.max.apply(null, sp) > 0 ? '<svg viewBox="0 0 100 34" aria-hidden="true"><path class="line" d="' + spark(sp) + '" fill="none" stroke="' + esc(x.a.couleur) + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') +
        '</div></a>';
    }).join('');
  }

  function afficherQualite(liste, recus) {
    var aLHeure = liste.filter(function (x) { return !x.absent && !x.retard; }).length;
    var retard = liste.filter(function (x) { return x.retard; }).map(function (x) { return x.a.nom; });
    var absents = liste.filter(function (x) { return x.absent; }).length;
    var err = somme(recus, function (x) { return g(x.r, 'qualite.erreurs_24h'); });
    var errApps = recus.filter(function (x) { return n(g(x.r, 'qualite.erreurs_24h')) > 0; }).map(function (x) { return x.a.nom; });
    var conf = somme(recus, function (x) { return g(x.r, 'revenus.a_confirmer_nb'); });
    var renouv = somme(recus, function (x) { return g(x.r, 'risques.renouvellements_30j'); });
    var tech = [
      { l: 'Résumés reçus à l\u2019heure', v: aLHeure + ' sur ' + liste.length, note: retard.length ? 'En retard : ' + retard.join(', ') : absents ? absents + ' pas encore reliée(s)' : 'Toutes les apps répondent', c: retard.length ? ROUGE : absents ? OR : VERT },
      { l: 'Erreurs signalées (24 h)', v: entier(err), note: errApps.length ? errApps.join(', ') : 'Aucune erreur', c: err ? ROUGE : VERT },
      { l: 'Paiements à confirmer', v: entier(conf), note: conf ? 'Voir « À décider »' : 'Rien en attente', c: conf ? OR : VERT },
      { l: 'Renouvellements (30 jours)', v: entier(renouv), note: renouv ? 'Prévenir les clients à l\u2019avance' : 'Aucun ce mois-ci', c: renouv ? OR : VERT }
    ];
    $('grille-tech').innerHTML = tech.map(function (t) {
      return '<div class="carte tech"><div class="tech-ic" style="background:' + t.c + '24"><i style="background:' + t.c + '"></i></div>' +
        '<div><span class="doux" style="font-size:12px">' + esc(t.l) + '</span><strong>' + esc(t.v) + '</strong><span style="font-size:12px;font-weight:600;color:' + t.c + '">' + esc(t.note) + '</span></div></div>';
    }).join('');
  }

  function afficherReglages(liste) {
    if (document.activeElement !== $('r-mois')) $('r-mois').value = n(etat.reglages.objectif_mois) || '';
    if (document.activeElement !== $('r-annee')) $('r-annee').value = n(etat.reglages.objectif_annee) || '';
    $('liste-liaisons').innerHTML = liste.map(function (x) {
      var t = x.absent ? 'En attente du premier envoi' : x.retard ? 'Dernier envoi ' + depuis(x.recu) : 'Relié · ' + depuis(x.recu);
      var c = x.absent ? GRIS : x.retard ? ROUGE : VERT;
      return '<div class="liaison"><span class="point" style="background:' + esc(x.a.couleur) + '"></span><span class="txt">' + esc(x.a.nom) + '<small style="color:' + c + '">' + esc(t) + '</small></span></div>';
    }).join('');
  }

  // ------------------------------------------------------------------ données
  function charger() {
    if (DEMO) { donneesDemo(); afficher(); return Promise.resolve(); }
    return Promise.all([
      sb.from('hub_apps').select('code, nom, couleur, site, console, ordre').order('ordre'),
      sb.from('hub_dernier').select('app, recu_le, resume'),
      sb.from('hub_reglages').select('cle, valeur')
    ]).then(function (res) {
      var err = res.filter(function (r) { return r.error; })[0];
      if (err) throw err.error;
      etat.apps = res[0].data || [];
      etat.derniers = {};
      (res[1].data || []).forEach(function (d) { etat.derniers[d.app] = d; });
      etat.reglages = {};
      (res[2].data || []).forEach(function (r) { etat.reglages[r.cle] = r.valeur; });
      afficher();
    });
  }

  function donneesDemo() {
    var A = [
      ['scholio', 'Scholio', '#FF8A4C', 312000, 14, 6, [180, 200, 230, 240, 270, 312], 1, 0, 1, [4, 4, 3, 2, 2, 4, 4]],
      ['maquis360', 'Maquis360', '#F5C04A', 196000, 8, 4, [120, 140, 150, 160, 175, 196], 0, 0, 2, [3, 4, 4, 4, 4, 3, 3]],
      ['monarche', 'MonArche', '#2BC4BF', 168000, 7, 3, [110, 120, 130, 140, 154, 168], 0, 0, 1, [2, 2, 2, 3, 4, 2, 2]],
      ['elicole', 'Élicole', '#7C9CFF', 150000, 3, 2, [40, 50, 60, 80, 100, 150], 2, 0, 0, [4, 4, 3, 0, 0, 4, 4]],
      ['quinca360', 'Quinca360', '#4FA3FF', 125000, 5, 2, [110, 118, 122, 125, 124, 125], 0, 0, 0, [3, 3, 3, 3, 1, 3, 3]],
      ['cheptelio', 'Cheptelio', '#D9875A', 88000, 4, 3, [50, 58, 66, 70, 76, 88], 0, 0, 0, [3, 3, 2, 2, 2, 3, 3]],
      ['geshote', 'GesHôte', '#E0B93F', 70000, 2, 1, [20, 30, 35, 40, 50, 70], 0, 0, 0, [2, 2, 3, 3, 3, 2, 2]],
      ['amicalo', 'Amicalo', '#9AA8FF', 50000, 2, 1, [60, 62, 58, 56, 55, 50], 0, 1, 0, [1, 1, 1, 2, 3, 1, 1]],
      ['plantatio', 'Plantatio', '#9CB86A', 45000, 1, 0, [45, 45, 45, 45, 45, 45], 0, 0, 0, [1, 1, 1, 1, 0, 1, 2]],
      ['gymnaso', 'Gymnaso', '#FF9F43', 40500, 1, 1, [0, 0, 0, 10, 25, 40], 0, 0, 0, [2, 2, 2, 3, 2, 2, 2]],
      ['rue360', 'Rue360', '#E07B5A', 0, 0, 0, [0, 0, 0, 0, 0, 0], 0, 0, 0, [0, 1, 0, 0, 0, 1, 0]],
      ['metre60', 'Mètre60', '#B48CFF', 0, 0, 0, [0, 0, 0, 0, 0, 0], 0, 0, 0, [0, 0, 1, 0, 0, 1, 1]]
    ];
    var noms = {
      scholio: ['Collège Moderne de Daloa', 'Famille Kouassi · Yamoussoukro'], maquis360: ['Maquis Chez Tantie Awa · San-Pedro', 'Le Kédjénou · Man'],
      monarche: ['Église Bethel · Bouaké', 'Assemblée de la Grâce · Odienné'], elicole: ['Groupe scolaire Les Lauriers · Korhogo']
    };
    var auj = new Date(), jours = [];
    for (var j = 6; j >= 0; j--) { var d = new Date(auj); d.setDate(d.getDate() - j); jours.push(d.toISOString().slice(0, 10)); }
    etat.apps = A.map(function (a, i) { return { code: a[0], nom: a[1], couleur: a[2], console: '#', site: '#', ordre: i + 1 }; });
    etat.reglages = { objectif_mois: 1500000, objectif_annee: 8000000 };
    etat.derniers = {};
    A.forEach(function (a, i) {
      var serie = [];
      for (var m = 11; m >= 0; m--) {
        var dm = new Date(auj.getFullYear(), auj.getMonth() - m, 1);
        var k = 11 - m, base = k >= 6 ? a[6][k - 6] * 1000 : Math.round(a[6][0] * 1000 * (0.4 + 0.1 * k));
        serie.push({ mois: dm.getFullYear() + '-' + String(dm.getMonth() + 1).padStart(2, '0'), revenus: base, payants: Math.max(0, Math.round(a[4] * (0.5 + k / 22))), nouveaux: (k + i) % 3 });
      }
      var decider = [];
      if (a[9] > 0) {
        for (var p = 0; p < a[9]; p++) decider.push({ type: 'paiement', titre: 'Paiement à confirmer', detail: (noms[a[0]] || ['Client'])[p % 2] + ' · déclaré hier', montant: [15000, 25000, 18000][p % 3] });
      }
      if (a[5] > 1) decider.push({ type: 'essai', titre: 'Essai qui finit vendredi', detail: (noms[a[0]] || ['Client d\u2019essai'])[0], montant: Math.round(a[3] / Math.max(1, a[4])) });
      if (a[8] > 0) decider.push({ type: 'echu', titre: 'Abonnement échu', detail: 'Un client n\u2019a pas renouvelé', montant: 25000 });
      etat.derniers[a[0]] = {
        app: a[0], recu_le: new Date(Date.now() - (i === 7 ? 4.5 : 0.05 + i * 0.02) * 3600000).toISOString(),
        resume: {
          v: 1, app: a[0],
          clients: { total: a[4] + a[5] + (a[4] ? 2 : 2), payants: a[4], essais: a[5], actifs_7j: a[4] + a[5] },
          revenus: { mrr: Math.round(a[3] * 0.92), mois: a[3], mois_prec: a[6][4] * 1000, annee: Math.round(a[3] * 6.3), a_confirmer_nb: a[9], a_confirmer_montant: somme(decider.filter(function (x) { return x.type === 'paiement'; }), function (x) { return x.montant; }), serie: serie },
          essais: { en_cours: a[5], finissent_7j: Math.ceil(a[5] / 3), termines_90j: a[5] + 2, convertis_90j: Math.round((a[5] + 2) * 0.35) },
          entonnoir: { demos_90j: a[4] * 8 + 10, comptes_90j: a[4] * 2 + 2, actifs_90j: Math.round(a[4] * 1.3) + 1, abonnes_90j: Math.round(a[4] * 0.4) },
          risques: { echus_30j: a[8], renouvellements_30j: i % 3 },
          usage: { jours: jours.map(function (jj, x) { return { jour: jj, actifs: a[10][x] * (a[4] + 1) }; }) },
          qualite: { erreurs_24h: a[7], erreurs_7j: a[7] * 3 },
          a_decider: decider
        }
      };
    });
  }

  // ------------------------------------------------------------------ connexion
  function erreurConnexion(msg) { var e = $('c-erreur'); e.textContent = msg; e.hidden = !msg; }

  function entrer() {
    montrer('ecran-hub');
    return sb.rpc('hub_est_equipe').then(function (r) {
      if (r.error) throw r.error;
      if (!r.data) {
        montrer('ecran-connexion');
        erreurConnexion('Cette adresse n\u2019a pas accès au Hub. Demandez à Yves de l\u2019ajouter à l\u2019équipe.');
        return sb.auth.signOut();
      }
      return charger();
    }).catch(function (e) {
      montrer('ecran-connexion');
      erreurConnexion('Le Hub ne répond pas : ' + (e && e.message ? e.message : 'réessayez dans un instant.'));
    });
  }

  function brancherConnexion() {
    $('form-connexion').addEventListener('submit', function (ev) {
      ev.preventDefault();
      erreurConnexion('');
      var b = ev.target.querySelector('button[type=submit]');
      b.disabled = true; b.textContent = 'Connexion…';
      sb.auth.signInWithPassword({ email: $('c-email').value.trim(), password: $('c-mdp').value }).then(function (r) {
        b.disabled = false; b.textContent = 'Se connecter';
        if (r.error) { erreurConnexion(/invalid/i.test(r.error.message) ? 'Adresse ou mot de passe incorrect.' : r.error.message); return; }
        $('c-mdp').value = '';
        entrer();
      });
    });
    $('c-oubli').addEventListener('click', function () {
      var email = $('c-email').value.trim();
      if (!email) { erreurConnexion('Écrivez d\u2019abord votre adresse e-mail.'); return; }
      sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/hub' }).then(function (r) {
        erreurConnexion(r.error ? r.error.message : 'Si cette adresse fait partie de l\u2019équipe, un e-mail vient de partir.');
      });
    });
    $('form-nouveau-mdp').addEventListener('submit', function (ev) {
      ev.preventDefault();
      sb.auth.updateUser({ password: $('n-mdp').value }).then(function (r) {
        if (r.error) { var e = $('n-erreur'); e.textContent = r.error.message; e.hidden = false; return; }
        $('form-nouveau-mdp').hidden = true; $('form-connexion').hidden = false;
        entrer();
      });
    });
  }

  function brancherHub() {
    $('btn-actualiser').addEventListener('click', function () { charger(); });
    $('btn-deconnexion').addEventListener('click', function () {
      if (DEMO) { location.href = '/hub'; return; }
      sb.auth.signOut().then(function () { montrer('ecran-connexion'); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-periode]'), function (b) {
      b.addEventListener('click', function () {
        etat.periode = Number(b.getAttribute('data-periode'));
        Array.prototype.forEach.call(document.querySelectorAll('[data-periode]'), function (x) { x.classList.toggle('on', x === b); });
        graphRevenus(serieTotale(appsAvecResume().filter(function (x) { return !x.absent; }), 12).slice(12 - etat.periode));
      });
    });
    $('form-objectifs').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var m = Math.max(0, Math.round(n($('r-mois').value))), a = Math.max(0, Math.round(n($('r-annee').value)));
      if (DEMO) { etat.reglages.objectif_mois = m; etat.reglages.objectif_annee = a; afficher(); $('r-message').textContent = 'Changé (démonstration : rien n\u2019est enregistré).'; return; }
      var now = new Date().toISOString();
      Promise.all([
        sb.from('hub_reglages').update({ valeur: m, modifie_le: now }).eq('cle', 'objectif_mois'),
        sb.from('hub_reglages').update({ valeur: a, modifie_le: now }).eq('cle', 'objectif_annee')
      ]).then(function (res) {
        var e = res.filter(function (r) { return r.error; })[0];
        $('r-message').textContent = e ? 'Non enregistré : ' + e.error.message : 'Objectifs enregistrés.';
        if (!e) charger();
      });
    });
    // Rubrique active dans le menu
    var liens = Array.prototype.slice.call(document.querySelectorAll('.nav a'));
    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entrees) {
        entrees.forEach(function (en) {
          if (en.isIntersecting) liens.forEach(function (l) { l.classList.toggle('on', l.getAttribute('href') === '#' + en.target.id); });
        });
      }, { rootMargin: '-30% 0px -60% 0px' });
      liens.forEach(function (l) { var s = document.querySelector(l.getAttribute('href')); if (s) obs.observe(s); });
    }
    // Actualisation automatique toutes les 5 minutes
    setInterval(function () { if (!document.hidden) charger(); }, 300000);
  }

  // ------------------------------------------------------------------ démarrage
  function demarrer() {
    brancherHub();
    if (DEMO) { montrer('ecran-hub'); charger(); return; }
    fetch('/api/hub/config', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (cfg) {
      if (!cfg.url || !cfg.cle || !window.supabase) {
        montrer('ecran-connexion');
        erreurConnexion('Le Hub n\u2019est pas encore branché à sa base. En attendant, vous pouvez voir la démonstration.');
        $('form-connexion').querySelector('button[type=submit]').disabled = true;
        return;
      }
      sb = window.supabase.createClient(cfg.url, cfg.cle, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      brancherConnexion();
      sb.auth.onAuthStateChange(function (evt) {
        if (evt === 'PASSWORD_RECOVERY') { montrer('ecran-connexion'); $('form-connexion').hidden = true; $('form-nouveau-mdp').hidden = false; }
      });
      sb.auth.getSession().then(function (r) {
        if (r.data && r.data.session) entrer(); else montrer('ecran-connexion');
      });
    }).catch(function () {
      montrer('ecran-connexion');
      erreurConnexion('Impossible de joindre le Hub. Vérifiez la connexion internet.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})();
