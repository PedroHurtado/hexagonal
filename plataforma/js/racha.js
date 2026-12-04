// Ánimo: chispas hexagonales al acertar y avisos en los hitos de la racha.
// H.chispas(el, n) lanza n hexágonos desde el centro de `el`; H.aviso(titulo, sub) enseña un aviso breve.
// H.hitoRacha() dice qué celebrar tras el último acierto (o null).
(function () {
  'use strict';
  const H = window.H;
  const { h } = H;

  const sinMovimiento = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Los colores de las zonas del hexágono: dominio, aplicación, adaptadores y el acento.
  const COLORES = ['var(--dom)', 'var(--app)', 'var(--infra)', 'var(--acento)', 'var(--ok)'];

  let capa = null;
  function laCapa() {
    if (!capa || !capa.isConnected) {
      capa = h('div', { class: 'capa-chispas', 'aria-hidden': 'true' });
      document.body.append(capa);
    }
    return capa;
  }

  H.chispas = function (el, n) {
    if (!el || sinMovimiento()) return;
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const c = laCapa();
    for (let i = 0; i < n; i++) {
      const ang = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
      const dist = 40 + Math.random() * (n > 16 ? 140 : 70);
      const tam = 6 + Math.random() * (n > 16 ? 10 : 6);
      const s = h('span', { class: 'chispa' });
      s.style.cssText = `left:${x}px;top:${y}px;width:${tam}px;height:${tam * 1.1}px;background:${COLORES[i % COLORES.length]};` +
        `--dx:${Math.cos(ang) * dist}px;--dy:${Math.sin(ang) * dist - 20}px;--giro:${(Math.random() - 0.5) * 360}deg;animation-delay:${Math.random() * 60}ms`;
      s.addEventListener('animationend', () => s.remove());
      c.append(s);
    }
  };

  let tAviso = 0;
  H.aviso = function (titulo, sub) {
    const viejo = document.querySelector('.aviso-racha');
    if (viejo) viejo.remove();
    clearTimeout(tAviso);
    const a = h(
      'div',
      { class: 'aviso-racha', role: 'status' },
      h('span', { class: 'aviso-hex', 'aria-hidden': 'true' }),
      h('div', null, h('p', { class: 'aviso-titulo' }, titulo), sub ? h('p', { class: 'aviso-sub' }, sub) : null)
    );
    document.body.append(a);
    tAviso = setTimeout(() => {
      a.classList.add('sale');
      setTimeout(() => a.remove(), 350);
    }, 2400);
  };

  const FRASES = {
    3: 'Vas cogiendo el hilo.',
    5: 'Esto ya se está quedando.',
    10: 'Racha de arquitecto.',
    15: 'El núcleo no se toca, y tú no fallas.',
    20: 'Imparable.',
  };

  /** Qué celebrar tras el último acierto registrado: un récord nuevo (una vez por racha) o un hito. */
  H.hitoRacha = function () {
    const e = H.estado();
    const racha = e.racha || 0;
    const previo = e.recordPrevio || 0;
    if (racha === previo + 1 && previo >= 5) return { titulo: `Nuevo récord: ${racha} seguidas`, sub: `Tu mejor racha era de ${previo}.`, fuerte: true };
    if (FRASES[racha] || (racha > 20 && racha % 5 === 0)) return { titulo: `${racha} seguidas`, sub: FRASES[racha] || 'Imparable.', fuerte: racha >= 10 };
    return null;
  };
})();
