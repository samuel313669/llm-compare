function formatMoney(n) {
  return `¥${n.toFixed(1)}`;
}

function slaProgress(order) {
  const total = order.slaSec * 1000;
  const left = Math.max(0, order.deadline - performance.now());
  return left / total;
}

function refreshUI() {
  const m = getPublicState().metrics;
  document.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k;
    if (k === 'revenue') el.textContent = formatMoney(m.revenue);
    else if (k === 'onTimeRate') el.textContent = `${Math.round(m.onTimeRate * 100)}%`;
    else if (k === 'lateCount') el.textContent = String(m.lateCount);
    else if (k === 'activeOrders') el.textContent = String(m.activeOrders);
    else if (k === 'closedEdges') el.textContent = String(m.closedEdges);
    else if (k === 'replanCount') el.textContent = String(m.replanCount);
  });

  const list = document.getElementById('order-list');
  if (list) {
    const orders = SimState.orders.filter((o) => o.status === 'pending' || o.status === 'assigned');
    list.innerHTML = orders
      .slice(0, 8)
      .map((o) => {
        const urgent = o.slaSec <= RND.URGENT_SLA_SEC || slaProgress(o) < 0.25;
        const pct = Math.round(slaProgress(o) * 100);
        const ringColor = pct > 40 ? 'var(--ok)' : pct > 15 ? 'var(--warn)' : 'var(--err)';
        return `<div class="order-card${urgent ? ' urgent' : ''}" data-order-id="${o.id}">
          <span class="sla-ring" style="border-color:${ringColor};transform:rotate(${360 * (1 - slaProgress(o))}deg)"></span>
          <strong>${o.id}</strong> ${o.tags.join('·')} · ${formatMoney(o.pay)}
          ${urgent ? '<span style="color:var(--warn)">即将超时</span>' : ''}
          <div style="font-size:10px;color:var(--muted)">${o.status} · SLA ${pct}%</div>
          ${
            o.status === 'pending' && !SimState.autoDispatch
              ? `<div style="margin-top:4px">${SimState.couriers
                  .map(
                    (c) =>
                      `<button type="button" class="btn assign-btn" data-order="${o.id}" data-courier="${c.id}">${c.name}</button>`
                  )
                  .join(' ')}</div>`
              : ''
          }
        </div>`;
      })
      .join('');
  }

  const clist = document.getElementById('courier-list');
  if (clist) {
    clist.innerHTML = SimState.couriers
      .map((c) => {
        const sel = c.id === SimState.selectedCourierId ? ' selected' : '';
        return `<div class="courier-row${sel}" data-courier-id="${c.id}">
          <span style="color:hsl(${c.hue},80%,60%)">●</span>
          <span style="flex:1">${c.name}<br/><small>${c.state} · ${c.load.length}/${RND.COURIER_MAX_LOAD}单</small></span>
          <div class="battery"><i style="width:${Math.round(c.battery * 100)}%"></i></div>
        </div>`;
      })
      .join('');
  }

  const track = document.getElementById('track-panel');
  const sc = SimState.couriers.find((c) => c.id === SimState.selectedCourierId);
  if (track) {
    if (!sc) {
      track.className = 'empty';
      track.textContent = '点击骑手查看路径与载单队列';
    } else {
      track.className = '';
      const orders = sc.load
        .map((id) => SimState.orders.find((o) => o.id === id))
        .filter(Boolean)
        .map((o) => `${o.id}(${o.picked ? '送' : '取'})`)
        .join(' → ');
      track.innerHTML = `<strong>${sc.name}</strong> · 重规划 ${sc.replans} 次<br/>
        路径边数 ${sc.pathEdges.length} · 电量 ${Math.round(sc.battery * 100)}%<br/>
        载单队列：${orders || '（空）'}`;
    }
  }

  document.querySelectorAll('[data-speed]').forEach((btn) => {
    const sp = Number(btn.dataset.speed);
    btn.classList.toggle('active', SimState.simSpeed === sp && !SimState.paused);
  });
  if (SimState.paused) {
    document.querySelector('[data-speed="0"]')?.classList.add('active');
  }
}

function bindUI(canvas) {
  const auto = document.getElementById('auto-dispatch');
  if (auto) {
    auto.addEventListener('change', () => {
      SimState.autoDispatch = auto.checked;
    });
  }

  document.querySelector('[data-testid="toolbar"]')?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('.btn');
    if (!btn) return;
    if (btn.dataset.speed !== undefined) {
      const sp = Number(btn.dataset.speed);
      SimState.paused = sp === 0;
      SimState.simSpeed = sp === 0 ? SimState.simSpeed || 1 : sp;
      document.querySelectorAll('[data-speed]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
    }
    if (btn.dataset.testid === 'btn-storm') triggerStorm();
    if (btn.dataset.testid === 'btn-audio') {
      AudioEngine.resume();
      const on = AudioEngine.toggle();
      btn.textContent = on ? '🔊' : '🔇';
    }
  });

  canvas.addEventListener('click', (ev) => {
    AudioEngine.resume();
    const rect = canvas.getBoundingClientRect();
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const w = screenToWorld(sx, sy);
    const edge = pickEdgeAt(SimState.graph, w.x, w.y);
    if (edge) toggleEdge(edge.id);
  });

  document.getElementById('courier-list')?.addEventListener('click', (ev) => {
    const row = ev.target.closest('[data-courier-id]');
    if (!row) return;
    SimState.selectedCourierId = row.dataset.courierId;
    refreshUI();
  });

  document.getElementById('order-list')?.addEventListener('click', (ev) => {
    const b = ev.target.closest('.assign-btn');
    if (!b) return;
    assignOrderToCourier(b.dataset.order, b.dataset.courier);
    refreshUI();
  });
}