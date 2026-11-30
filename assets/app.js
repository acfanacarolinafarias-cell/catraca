import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import * as CFG from './config.js';

const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const sb = configured ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: 'pkce', persistSession: true, detectSessionInUrl: true } }) : null;
const BASE_URL = location.origin + location.pathname;

/* ================= utilidades ================= */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = n => BRL.format(Number(n) || 0);
const num = n => new Intl.NumberFormat('pt-BR').format(Number(n) || 0);
const pad = n => String(n).padStart(2, '0');
const toLocalInput = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fromLocalInput = v => { const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
const fmtLong = iso => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const fmtShort = iso => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const fmtDate = s => s ? new Date(s + 'T12:00').toLocaleDateString('pt-BR') : '—';
const isPast = ev => new Date(ev.starts_at).getTime() < Date.now() - 6 * 3600e3;
const digits = s => String(s || '').replace(/\D/g, '');
const sortTypes = ts => [...(ts || [])].sort((a, b) => (a.sort - b.sort) || String(a.name).localeCompare(b.name));
const half = p => Math.round(Number(p) * 50) / 100;

function validCPF(v) {
  const c = digits(v); if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (let t = 9; t < 11; t++) { let s = 0; for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i); if (((s * 10) % 11) % 10 !== Number(c[t])) return false; }
  return true;
}
function validCNPJ(v) {
  const c = digits(v); if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += Number(c[i]) * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}
function fmtDoc(type, v) {
  const c = digits(v);
  if (type === 'PF' && c.length === 11) return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (type === 'PJ' && c.length === 14) return c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return c;
}
const instField = (v, idp) => `<div class="field"><label for="${idp}-inst">Parcelamento máximo no cartão</label><select id="${idp}-inst" name="max_installments">${Array.from({ length: 12 }, (_, i) => i + 1).map(n => `<option value="${n}" ${n === (Number(v) || 1) ? 'selected' : ''}>${n === 1 ? 'Só à vista' : `Até ${n}×`}</option>`).join('')}</select><span class="note">O comprador paga a tarifa maior do parcelado. Você recebe sua parte ao longo das parcelas.</span></div>`;
// Valor de cada parcela como o Asaas calcula: iguais, arredondadas para baixo; os centavos que sobram vão na última
const parcela = (total, n) => n > 1 ? Math.floor(Math.round(total * 100) / n) / 100 : total;
const fmtParcelas = (total, n) => {
  const p = parcela(total, n), last = Math.round((total - p * (n - 1)) * 100) / 100;
  return Math.abs(last - p) < 0.005 ? `${n}× de ${money(p)}` : `${n - 1}× de ${money(p)} + 1× de ${money(last)}`;
};
// Ingressos identificados: dados que o organizador pode pedir para cada ingresso
const HOLDER_FIELDS = [['name', 'Nome completo'], ['cpf', 'CPF'], ['email', 'E-mail'], ['phone', 'Celular']];
const holderOn = ev => HOLDER_FIELDS.some(([k]) => ['optional', 'required'].includes(ev?.holder_fields?.[k]));
const buyerFields = ev => `<div class="field full"><span class="label">Limite de ingressos por comprador</span>
    <div class="row"><input id="e-maxbuy" name="max_per_buyer" type="number" min="1" max="100" step="1" placeholder="Sem limite" value="${esc(ev.max_per_buyer ?? '')}" style="max-width:140px">
    <span class="note">Soma todas as compras da mesma conta neste evento. Deixe vazio para não limitar.</span></div></div>
  <fieldset class="field full holder"><legend>Ingressos identificados</legend>
    <p class="note" style="margin:0">Escolha os dados pedidos para cada ingresso na compra. O nome aparece no ingresso e na tela da portaria. Deixe tudo em “Não pedir” para ingressos sem identificação.</p>
    <div class="idgrid">${HOLDER_FIELDS.map(([k, t]) => `<label for="hf-${k}">${t}</label><select id="hf-${k}" name="hf_${k}">${[['off', 'Não pedir'], ['optional', 'Opcional'], ['required', 'Obrigatório']].map(([v, l]) => `<option value="${v}" ${(ev.holder_fields?.[k] || 'off') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`).join('')}</div>
  </fieldset>`;
const readBuyerFields = fd => {
  const max = Number(fd.get('max_per_buyer'));
  const hf = {}; for (const [k] of HOLDER_FIELDS) { const v = fd.get('hf_' + k); if (v === 'optional' || v === 'required') hf[k] = v; }
  return { max_per_buyer: Number.isInteger(max) && max >= 1 ? Math.min(max, 100) : null, holder_fields: hf };
};
const readInst = fd => Math.max(1, Math.min(12, Number(fd.get('max_installments')) || 1));
const orgName = o => o ? (o.trade_name || o.legal_name) : '';
const fmtCharge = ev => ev.platform_fee_type === 'fixed' ? `${money(ev.platform_fee_fixed)} por ingresso vendido` : `${num(ev.platform_pct)}% sobre as vendas`;
const getSettings = async () => (await sb.from('settings').select('*').eq('id', 1).maybeSingle()).data
  || { default_fee_pct: 10, default_platform_type: 'percent', default_platform_pct: 5, default_platform_fixed: 0 };
// Campos de cobrança da plataforma (só a administração vê e edita)
function chargeFields(v, idp) {
  const fixed = v.type === 'fixed';
  return `<div class="field"><label for="${idp}-ptype">Cobrança da plataforma</label>
      <select id="${idp}-ptype" name="platform_fee_type" data-change="ptype-fee">
        <option value="percent" ${fixed ? '' : 'selected'}>Percentual sobre as vendas</option>
        <option value="fixed" ${fixed ? 'selected' : ''}>Valor fixo por ingresso vendido</option></select></div>
    <div class="field" data-fee="percent" ${fixed ? 'hidden' : ''}><label for="${idp}-ppct">Percentual da plataforma (%)</label><input id="${idp}-ppct" name="platform_pct" type="number" min="0" max="100" step="0.5" value="${esc(v.pct)}"></div>
    <div class="field" data-fee="fixed" ${fixed ? '' : 'hidden'}><label for="${idp}-pfix">Valor por ingresso (R$)</label><input id="${idp}-pfix" name="platform_fee_fixed" type="number" min="0" step="0.01" value="${esc(v.fixed)}"></div>`;
}
const chargeToggle = el => { const f = el.closest('form'); f.querySelectorAll('[data-fee]').forEach(x => { x.hidden = x.dataset.fee !== el.value; }); };
const readCharge = fd => ({ platform_fee_type: fd.get('platform_fee_type') === 'fixed' ? 'fixed' : 'percent', platform_pct: Number(fd.get('platform_pct')) || 0, platform_fee_fixed: Number(fd.get('platform_fee_fixed')) || 0 });

/* ---------- QR Code ---------- */
const loadScript = (src, name) => window[name] ? Promise.resolve(window[name]) : new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = src;
  s.onload = () => res(window[name]); s.onerror = () => rej(new Error('Não foi possível carregar o leitor de QR Code. Verifique a conexão.'));
  document.head.append(s);
});
const CODE_RE = /[A-HJ-NP-Z2-9]{6}-\d{1,3}/;
const normCode = raw => { const s = String(raw || '').toUpperCase().replace(/\s+/g, ''); const m = s.match(CODE_RE); return m ? m[0] : s; };
function qrSvg(qrcode, text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
async function drawQRs() {
  const els = $app.querySelectorAll('[data-qr]'); if (!els.length) return;
  try { const qrcode = await loadScript('assets/vendor/qrcode.js', 'qrcode'); els.forEach(el => { el.innerHTML = qrSvg(qrcode, el.dataset.qr); }); }
  catch (_) { els.forEach(el => { el.hidden = true; }); }
}
// Toque no QR: abre ampliado (ajuda na leitura na porta)
document.addEventListener('click', async e => {
  const z = e.target.closest('[data-zoom]');
  if (z) {
    const qrcode = await loadScript('assets/vendor/qrcode.js', 'qrcode').catch(() => null); if (!qrcode) return;
    const ov = document.createElement('div'); ov.className = 'qr-zoom'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'QR Code ampliado');
    ov.innerHTML = `<div class="qr-zoom-card"><div class="qr-big">${qrSvg(qrcode, z.dataset.zoom)}</div><div class="code">${esc(z.dataset.zoom)}</div><p class="note">Toque em qualquer lugar para fechar</p></div>`;
    ov.addEventListener('click', () => ov.remove()); document.body.append(ov);
  }
});
let audioCtx = null;
function beep(ok) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = ok ? 'sine' : 'square'; o.frequency.value = ok ? 880 : 220; g.gain.value = 0.08;
    o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (ok ? 0.15 : 0.45));
  } catch (_) {}
}

function toast(msg, kind = 'ok') {
  const box = document.getElementById('toast');
  const el = document.createElement('div'); el.className = 't ' + kind; el.textContent = msg;
  box.append(el); setTimeout(() => el.remove(), kind === 'bad' ? 6000 : 3500);
}
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || '';
  if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/Email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
  if (/User already registered/i.test(m)) return 'Já existe uma conta com este e-mail. Use "Entrar" ou "Esqueci a senha".';
  if (/Password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  if (/JWT|session.*(expired|missing)/i.test(m)) return 'Sua sessão expirou. Entre novamente.';
  if (/organizers_email_key/.test(m)) return 'Já existe um organizador com este e-mail.';
  if (/organizers_document_key/.test(m)) return 'Já existe um organizador com este CPF/CNPJ.';
  if (/organizers_document_len/.test(m)) return 'CPF precisa de 11 dígitos e CNPJ de 14.';
  if (/sold_le_capacity/.test(m)) return 'A quantidade não pode ficar abaixo do que já foi vendido.';
  if (/violates foreign key constraint/i.test(m)) return 'Não é possível excluir: já existem ingressos emitidos.';
  if (/row-level security|permission denied/i.test(m)) return 'Você não tem permissão para esta ação.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com o servidor. Verifique sua internet.';
  return m || 'Algo deu errado. Tente de novo.';
}
const must = ({ data, error }) => { if (error) throw error; return data; };

/* ================= sessão ================= */
const me = { user: null, profile: null, organizers: [], staff: [] };
const isAdmin = () => me.profile?.role === 'admin';
const isOrganizer = () => me.organizers.length > 0;
const isStaff = () => me.staff.length > 0;
const staffEventIds = () => [...new Set(me.staff.flatMap(s => (s.staff_events || []).map(x => x.event_id)))];
const managesEvent = ev => isAdmin() || me.organizers.some(o => o.id === ev.organizer_id);

async function loadMe(session) {
  me.user = session?.user || null; me.profile = null; me.organizers = []; me.staff = [];
  if (!me.user) return;
  const [p, o, s] = await Promise.all([
    sb.from('profiles').select('*').eq('id', me.user.id).maybeSingle(),
    sb.from('organizers').select('*').eq('user_id', me.user.id),
    sb.from('staff').select('id,organizer_id,name,staff_events(event_id)').eq('user_id', me.user.id)
  ]);
  me.profile = p.data || null; me.organizers = o.data || []; me.staff = s.data || [];
}
function homeFor() { return isAdmin() ? '#/admin' : isOrganizer() ? '#/painel' : isStaff() ? '#/portaria' : '#/'; }

/* ================= roteamento ================= */
let actions = {}, forms = {}, teardown = null;
function mount(html, a = {}, f = {}) { $app.innerHTML = html; actions = a; forms = f; }
const loading = () => mount('<p class="note">Carregando…</p>');
const go = h => { if (location.hash === h) route(); else location.hash = h; };

$app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  const fn = actions[b.dataset.act]; if (fn) { e.preventDefault(); fn(b, e); }
});
$app.addEventListener('change', e => { const fn = actions['change:' + (e.target.dataset.change || '')]; if (fn) fn(e.target, e); });
$app.addEventListener('input', e => { const fn = actions['input:' + (e.target.dataset.input || '')]; if (fn) fn(e.target, e); });
$app.addEventListener('submit', async e => {
  const f = e.target, fn = forms[f.dataset.form]; if (!fn) return;
  e.preventDefault();
  const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try { await fn(new FormData(f), f); }
  catch (err) { toast(errMsg(err), 'bad'); }
  finally { if (btn && btn.isConnected) btn.disabled = false; }
});

function requireLogin() {
  if (me.user) return true;
  try { sessionStorage.setItem('next', location.hash); } catch (_) {}
  go('#/entrar'); return false;
}

const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
function renderNav() {
  const h = location.hash || '#/';
  const links = [['#/', 'Eventos']];
  if (me.user) links.push(['#/meus-ingressos', 'Meus ingressos']);
  if (isOrganizer()) links.push(['#/painel', 'Meus eventos']);
  if (isStaff()) links.push(['#/portaria', 'Portaria']);
  if (isAdmin()) links.push(['#/admin', 'Administração']);
  links.push(['#/ajuda', 'Dúvidas']);
  const active = l => l === '#/' ? (h === '#/' || h === '#' || h.startsWith('#/evento')) : h.startsWith(l);
  $nav.innerHTML = links.map(([l, t]) => `<a class="tab" href="${l}" ${active(l) ? 'aria-current="page"' : ''}>${t}</a>`).join('') +
    (me.user ? `<a class="tab who-link" href="#/perfil" title="Meu perfil · ${esc(me.user.email)}" ${h.startsWith('#/perfil') ? 'aria-current="page"' : ''}><span class="avatar" aria-hidden="true">${esc(initials(me.profile?.full_name || me.user.email))}</span><span class="who">${esc(me.profile?.full_name || me.user.email)}</span></a><button class="tab" id="logout" type="button">Sair</button>`
             : `<a class="tab" href="#/entrar" ${h.startsWith('#/entrar') ? 'aria-current="page"' : ''}>Entrar</a>`);
}
// Sair: encerra no servidor e, mesmo que a sessão já não exista lá (ex.: saiu em outro aparelho),
// apaga a sessão guardada neste navegador. Antes, um erro do servidor deixava a pessoa logada.
async function logout() {
  try { await sb.auth.signOut(); } catch (_) {}
  try { await sb.auth.signOut({ scope: 'local' }); } catch (_) {}
  try { for (const k of Object.keys(localStorage)) if (/^sb-.*-auth-token/.test(k)) localStorage.removeItem(k); } catch (_) {}
  try { window.google?.accounts?.id?.disableAutoSelect(); } catch (_) {}
  await loadMe(null); toast('Você saiu da sua conta.');
  if (location.hash === '#/' || !location.hash) route(); else location.hash = '#/';
}
$nav.addEventListener('click', e => {
  if (e.target.closest('#logout')) { e.preventDefault(); logout(); }
});

async function route() {
  if (teardown) { try { teardown(); } catch (_) {} teardown = null; }
  renderNav();
  if (!configured) return vSetup();
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c, d] = parts;
  window.scrollTo(0, 0);
  try {
    switch (a) {
      case undefined: return await vHome();
      case 'evento': return await vEvent(b);
      case 'pedido': return requireLogin() && await vOrder(b);
      case 'convite': return await vInvite(b);
      case 'ingresso': return await vGuestTicket(b);
      case 'pagamento': return requireLogin() && await vPay(b);
      case 'entrar': return me.user ? go(homeFor()) : vLogin(b || 'entrar');
      case 'nova-senha': return vNewPassword();
      case 'perfil': return vProfile();
      case 'meus-ingressos': return requireLogin() && await vMyTickets(b);
      case 'ajuda': return vHelp();
      case 'app': return vInstall();
      case 'painel':
        if (!requireLogin()) return;
        if (b === 'evento') return await vManage(c, d || 'info');
        if (b === 'dados') return await vOrgData();
        if (b === 'equipe') return await vTeam(c);
        return await vPanel();
      case 'portaria':
        if (!requireLogin()) return;
        return b ? await vDoor(b) : await vDoorList();
      case 'admin':
        if (!requireLogin()) return;
        if (!isAdmin()) return vMessage('Acesso restrito', 'Esta área é só da administração.');
        if (b === 'organizador') return await vAdminOrganizer(c);
        return await vAdmin(b || 'eventos');
      default: return vMessage('Página não encontrada', 'O endereço não existe ou mudou.');
    }
  } catch (err) {
    mount(`<div class="msg bad">${esc(errMsg(err))}</div><div><a class="btn" href="#/">Voltar ao início</a></div>`);
  }
}

function vMessage(title, text) {
  mount(`<div class="empty"><h2>${esc(title)}</h2><p>${esc(text)}</p><a class="btn" href="#/">Voltar ao início</a></div>`);
}

function vSetup() {
  mount(`<div class="panel medium"><h2>Falta conectar o banco de dados</h2>
    <p>Este site usa o Supabase para login e dados. Para ativar:</p>
    <ol>
      <li>Crie um projeto em <a href="https://supabase.com" target="_blank" rel="noopener">supabase.com</a>.</li>
      <li>No <b>SQL Editor</b>, rode o arquivo <code>supabase/schema.sql</code> deste repositório.</li>
      <li>Em <b>Project Settings → API</b>, copie a URL e a chave <i>anon</i> para <code>assets/config.js</code>.</li>
    </ol>
    <p class="note">O passo a passo completo está no README do repositório.</p></div>`);
}

/* ================= vitrine ================= */
// Público lê os lotes pela visão ticket_types_public (quantidade só aparece se o organizador escolheu mostrar)
const LOT_FIELDS = 'id,name,price,capacity,allows_half,sort,sold,sales_start,sales_end,show_remaining';
const LOT_PUBLIC = LOT_FIELDS + ',available';
const EV_PUBLIC = `id,name,starts_at,venue,city,description,fee_pct,max_installments,max_per_buyer,holder_fields,published,ticket_types:ticket_types_public(${LOT_PUBLIC},sold_out)`;
const EV_OWNER = `id,name,starts_at,venue,city,description,fee_pct,max_installments,max_per_buyer,holder_fields,published,ticket_types(${LOT_FIELDS})`;
// Situação de venda de um lote agora: 'soon' (ainda não começou), 'ended' (período acabou), 'soldout' ou 'on'
const lotState = t => {
  const now = Date.now();
  if (t.sold_out || (t.capacity != null && t.sold != null && t.sold >= t.capacity)) return 'soldout';
  if (t.sales_start && now < new Date(t.sales_start).getTime()) return 'soon';
  if (t.sales_end && now > new Date(t.sales_end).getTime()) return 'ended';
  return 'on';
};
const fmtDT = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às');

function evStats(ev) {
  const ts = ev.ticket_types || [];
  // Quantidades só entram na conta se todos os lotes mostram (ou se quem vê é o organizador)
  const known = ts.length > 0 && ts.every(t => t.capacity != null && t.sold != null);
  const cap = known ? ts.reduce((a, t) => a + t.capacity, 0) : 0, sold = known ? ts.reduce((a, t) => a + t.sold, 0) : 0;
  const open = ts.filter(t => lotState(t) === 'on');
  const prices = (open.length ? open : ts).map(t => t.allows_half ? half(t.price) : Number(t.price));
  const soldOut = ts.length > 0 && ts.every(t => lotState(t) === 'soldout');
  return { known, cap, sold, left: Math.max(0, cap - sold), pct: cap ? Math.min(100, Math.round(sold / cap * 100)) : 0, min: prices.length ? Math.min(...prices) : 0, free: ts.length > 0 && ts.every(t => Number(t.price) === 0), soldOut };
}

function ticketCard(ev, href) {
  const d = new Date(ev.starts_at), s = evStats(ev);
  const chips = [];
  if (!ev.published) chips.push('<span class="chip">Rascunho</span>');
  if (isPast(ev)) chips.push('<span class="chip">Encerrado</span>');
  else if (s.soldOut || (s.cap && s.left === 0)) chips.push('<span class="chip bad">Esgotado</span>');
  else if (s.known && s.pct >= 80) chips.push('<span class="chip bad">Últimos ingressos</span>');
  if ((ev.ticket_types || []).some(t => t.allows_half)) chips.push('<span class="chip">Meia-entrada</span>');
  return `<a class="ticket" href="${href}">
    <div class="stub">
      <span class="dow">${esc(d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''))}</span>
      <span class="day">${pad(d.getDate())}</span>
      <span class="mon">${esc(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))}</span>
      <span class="hr">${esc(d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}</span>
    </div>
    <div class="tbody">
      ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      <h3>${esc(ev.name)}</h3>
      <div class="meta">${esc(ev.venue)}${ev.city ? ' · ' + esc(ev.city) : ''}</div>
      <div class="tfoot">
        <div class="from">${s.free ? '<strong>Grátis</strong>' : `a partir de<strong>${money(s.min)}</strong>`}</div>
        ${s.known ? `<div style="display:grid;gap:4px;flex:1;max-width:180px">
          <div class="bar ${s.pct >= 80 ? 'hot' : ''}"><i style="width:${s.pct}%"></i></div>
          <div class="cap">${num(s.left)} de ${num(s.cap)} disponíveis</div>
        </div>` : ''}
      </div>
    </div>
  </a>`;
}

async function vHome() {
  loading();
  const evs = must(await sb.from('events').select(EV_PUBLIC).eq('published', true).gte('starts_at', new Date(Date.now() - 6 * 3600e3).toISOString()).order('starts_at'));
  mount(`<div class="page-head"><div><div class="eyebrow">Programação</div><h1>Próximos eventos</h1>
      <p>Escolha o evento, os lotes e a quantidade. Seus ingressos ficam guardados em “Meus ingressos”.</p></div></div>
    ${evs.length ? `<div class="grid">${evs.map(ev => ticketCard(ev, '#/evento/' + ev.id)).join('')}</div>`
      : `<div class="empty"><h2>Nenhum evento à venda agora</h2><p>Volte em breve para ver a programação.</p></div>`}`);
}

/* ================= evento + compra ================= */
// Taxa do meio de pagamento repassada ao comprador (mesma conta do banco: payment_fee_for)
function payFee(base, method, cfg, inst = 1) {
  if (!(base > 0) || !cfg?.payments_enabled) return 0;
  const f = Number(method === 'pix' ? cfg.pix_fee_fixed : cfg.card_fee_fixed) || 0;
  const p = Number(method === 'pix' ? cfg.pix_fee_pct
    : inst >= 7 ? cfg.card_fee_pct_7_12 : inst >= 2 ? cfg.card_fee_pct_2_6 : cfg.card_fee_pct) || 0;
  return Math.ceil(((base + f) / (1 - p / 100) - base) * 100 - 1e-6) / 100;
}

async function vEvent(id) {
  loading();
  const [ev, cfg] = await Promise.all([
    sb.from('events').select(EV_PUBLIC).eq('id', id).maybeSingle().then(must),
    getSettings()
  ]);
  if (!ev) return vMessage('Evento não encontrado', 'Ele pode ter sido removido ou ainda não foi publicado.');
  const types = sortTypes(ev.ticket_types);
  // Evento gratuito: todos os lotes a R$ 0. Inscrição confirmada na hora, sem pagamento, CPF nem taxa.
  const free = types.length > 0 && types.every(t => Number(t.price) === 0);
  const online = !!cfg.payments_enabled && !free;
  const cart = {};
  let method = 'pix';
  let inst = 1;
  const maxInst = Math.max(1, Math.min(12, Number(ev.max_installments) || 1));
  let coupon = null;
  const past = isPast(ev);
  // Desconto de um ingresso (mesma regra do banco: coupon_ticket_discount)
  const ticketDiscount = (t, kind, unit) => {
    if (!coupon) return 0;
    if (coupon.ticket_type_ids && !coupon.ticket_type_ids.includes(t.id)) return 0;
    if (kind === 'meia' && !coupon.include_half) return 0;
    return coupon.type === 'percent' ? Math.round(unit * Number(coupon.value)) / 100 : Math.min(Number(coupon.value), unit);
  };
  const inCart = tid => (cart[tid + '|inteira'] || 0) + (cart[tid + '|meia'] || 0);
  const cartTotal = () => Object.values(cart).reduce((a, q) => a + q, 0);
  const maxBuy = Number(ev.max_per_buyer) || null;
  let already = 0;   // ingressos que esta conta já tem neste evento (para o limite por pessoa)
  if (maxBuy && me.user) already = (await sb.from('orders').select('tickets(count)').eq('event_id', ev.id).eq('buyer_id', me.user.id).in('status', ['pending', 'confirmed']).is('issued_by', null)).data?.reduce((a, o) => a + (o.tickets?.[0]?.count || 0), 0) || 0;
  const canAdd = () => !maxBuy || already + cartTotal() < maxBuy;
  const ident = holderOn(ev);
  const holdVals = {};   // o que já foi digitado em cada ingresso, para não perder ao mudar a quantidade
  const lines = () => {
    const out = [];
    for (const t of types) for (const kind of ['inteira', 'meia']) {
      const q = cart[t.id + '|' + kind] || 0;
      if (q) { const unit = kind === 'meia' ? half(t.price) : Number(t.price); out.push({ t, kind, qty: q, unit, disc: ticketDiscount(t, kind, unit) }); }
    }
    const subtotal = out.reduce((a, l) => a + l.unit * l.qty, 0);
    const discount = Math.round(out.reduce((a, l) => a + l.disc * l.qty, 0) * 100) / 100;
    const fee = Math.round(subtotal * Number(ev.fee_pct)) / 100;   // taxa de serviço sobre o preço cheio
    const pfee = payFee(subtotal - discount + fee, method, cfg, method === 'card' ? inst : 1);
    return { out, subtotal, discount, fee, pfee, total: subtotal - discount + fee + pfee, count: out.reduce((a, l) => a + l.qty, 0) };
  };

  const drawLots = () => {
    document.getElementById('lots').innerHTML = types.length ? types.map(t => {
      const st = lotState(t);
      const left = t.capacity != null && t.sold != null ? Math.max(0, t.capacity - t.sold) : null;
      const avail = t.available != null ? Number(t.available) : left;   // quanto ainda dá para comprar agora (até 10)
      const status = st === 'soldout' ? ' · <span style="color:var(--bad)">esgotado</span>'
        : st === 'soon' ? ` · vendas a partir de ${esc(fmtDT(t.sales_start))}`
        : st === 'ended' ? ' · vendas encerradas'
        : (left != null ? ` · restam ${num(left)}` : '') + (t.sales_end ? ` · até ${esc(fmtDT(t.sales_end))}` : '');
      return [['inteira', Number(t.price)], ...(t.allows_half ? [['meia', half(t.price)]] : [])].map(([kind, price]) => {
        const k = t.id + '|' + kind, q = cart[k] || 0;
        const full = st !== 'on' || inCart(t.id) >= Math.min(avail ?? 10, 10) || !canAdd();
        return `<div class="lot"><div><div class="name">${esc(t.name)}${kind === 'meia' ? ' · Meia-entrada' : ''}</div>
          <div class="price">${price > 0 ? money(price) : 'Grátis'}${status}</div></div>
          ${past ? '' : `<div class="stepper"><button data-act="dec" data-k="${esc(k)}" ${q ? '' : 'disabled'} aria-label="Remover um">−</button><span>${q}</span><button data-act="inc" data-k="${esc(k)}" ${full ? 'disabled' : ''} aria-label="Adicionar um">+</button></div>`}</div>`;
      }).join('');
    }).join('') : '<p class="note">Os lotes ainda não foram cadastrados.</p>';
  };
  const drawHolders = () => {
    const box = document.getElementById('holders'); if (!box) return;
    box.querySelectorAll('input[data-h]').forEach(i => { holdVals[i.dataset.h] = i.value; });
    const c = lines(); let n = 0;
    const blocks = [];
    for (const l of c.out) for (let i = 0; i < l.qty; i++) {
      n++; const key = l.t.id + '|' + l.kind + '|' + i;
      const pre = n === 1 ? { name: me.profile?.full_name || '', email: me.user?.email || '', phone: fmtPhone(me.profile?.phone || '') } : {};
      blocks.push(`<fieldset class="holder"><legend>Ingresso ${n} · ${esc(l.t.name)}${l.kind === 'meia' ? ' (meia)' : ''}</legend>
        ${HOLDER_FIELDS.filter(([k]) => ['optional', 'required'].includes(ev.holder_fields[k])).map(([k, t]) => {
          const req = ev.holder_fields[k] === 'required', id = 'h-' + n + '-' + k, hk = key + '|' + k;
          const val = holdVals[hk] ?? pre[k] ?? '';
          const attrs = k === 'email' ? 'type="email" autocomplete="email"' : k === 'cpf' ? 'inputmode="numeric" autocomplete="off" placeholder="000.000.000-00" data-input="hcpf"' : k === 'phone' ? 'inputmode="tel" autocomplete="tel" placeholder="(41) 99999-9999" data-input="phone"' : 'autocomplete="name"';
          return `<div class="field"><label for="${id}">${t}${req ? '' : ' (opcional)'}</label><input id="${id}" data-h="${esc(hk)}" data-hk="${k}" data-hl="${esc(l.t.id + '|' + l.kind)}" ${attrs} ${req ? 'required' : ''} value="${esc(val)}"></div>`;
        }).join('')}</fieldset>`);
    }
    box.innerHTML = blocks.length ? `<span class="label">Dados de quem vai usar cada ingresso</span>${blocks.join('')}` : '';
  };
  const drawSummary = () => {
    const c = lines();
    document.getElementById('summary').innerHTML = c.count
      ? `<div class="sum">${c.out.map(l => `<div><span>${l.qty}× ${esc(l.t.name)}${l.kind === 'meia' ? ' (meia)' : ''}</span><span>${money(l.unit * l.qty)}</span></div>`).join('')}
        ${coupon ? `<div style="color:var(--ok)"><span>Cupom ${esc(coupon.code)}</span><span>${c.discount ? '−' + money(c.discount) : 'não vale para estes ingressos'}</span></div>` : ''}
        ${free ? '<div class="note"><span>Evento gratuito</span><span>sem taxas</span></div>' : `<div class="note"><span>Taxa de serviço (${num(ev.fee_pct)}%)</span><span>${money(c.fee)}</span></div>`}
        ${online && c.pfee ? `<div class="note"><span>Taxa do ${method === 'pix' ? 'Pix' : 'cartão'}</span><span>${money(c.pfee)}</span></div>` : ''}
        <div class="total"><span>Total</span><span>${money(c.total)}</span></div>
        ${online && method === 'card' && inst > 1 ? `<div class="note"><span>Em ${inst}× no cartão</span><span>${fmtParcelas(c.total, inst)}</span></div>` : ''}</div>`
      : '<p class="note">Adicione ingressos para ver o total.</p>';
    if (online) {
      const base = c.subtotal - c.discount + c.fee;
      document.querySelectorAll('[data-method-total]').forEach(el => {
        el.textContent = c.count ? money(base + payFee(base, el.dataset.methodTotal, cfg)) + (el.dataset.methodTotal === 'card' && maxInst > 1 ? ` · até ${maxInst}×` : '') : '';
      });
      // Parcelas: valor de cada opção, com a tarifa da faixa
      const box = document.getElementById('inst-box');
      if (box) {
        box.hidden = !(method === 'card' && maxInst > 1);
        const sel = document.getElementById('buyer-inst');
        if (sel && c.count) sel.innerHTML = Array.from({ length: maxInst }, (_, i) => i + 1).map(n => {
          const t = base + payFee(base, 'card', cfg, n);
          return `<option value="${n}" ${n === inst ? 'selected' : ''}>${n === 1 ? `À vista · ${money(t)}` : `${fmtParcelas(t, n)} · total ${money(t)}`}</option>`;
        }).join('');
      }
    }
    const lim = document.getElementById('limit-note');
    if (lim) lim.innerHTML = maxBuy ? (already >= maxBuy ? `<div class="msg info">Você já tem ${num(already)} ingresso(s) neste evento, o limite por pessoa.</div>` : `Limite de ${num(maxBuy)} ingresso(s) por pessoa${already ? ` · você já tem ${num(already)}` : ''}.`) : '';
    const btn = document.getElementById('buy-btn');
    if (btn) { btn.disabled = !c.count; btn.textContent = !c.count ? (online ? 'Ir para o pagamento' : free ? 'Garantir meu lugar' : 'Confirmar pedido') : online ? `Pagar ${money(c.total)}` : free ? `Garantir ${c.count === 1 ? 'meu lugar' : c.count + ' lugares'}` : `Confirmar ${c.count} ingresso${c.count > 1 ? 's' : ''}`; }
  };

  const hasHalf = types.some(t => t.allows_half);
  mount(`<div><a class="linkbtn" href="#/">← Todos os eventos</a></div>
  <div class="detail">
    <div class="panel">
      <div class="hero-ev">
        <div class="chips">${!ev.published ? '<span class="chip">Rascunho · só você vê</span>' : ''}${past ? '<span class="chip">Encerrado</span>' : ''}</div>
        <h1>${esc(ev.name)}</h1>
        <div class="facts"><span><b>Quando</b> ${esc(fmtLong(ev.starts_at))}</span><span><b>Onde</b> ${esc(ev.venue)}${ev.city ? ', ' + esc(ev.city) : ''}</span></div>
        ${ev.description ? `<p>${esc(ev.description)}</p>` : ''}
      </div>
      <div><h2>Ingressos</h2><div id="lots"></div>${maxBuy || ident ? `<p class="note" id="limit-note"></p>${ident ? '<p class="note">Ingressos identificados: na compra, informe os dados de quem vai usar cada ingresso.</p>' : ''}` : ''}</div>
      ${hasHalf ? '<p class="note">Meia-entrada (Lei 12.933/2013): estudantes, pessoas com deficiência e acompanhante, jovens de baixa renda e pessoas idosas. Apresente o documento na entrada.</p>' : ''}
    </div>
    <div class="panel sticky">
      <h2>Seu pedido</h2>
      <div id="summary"></div>
      ${past ? '<div class="msg info">As vendas deste evento foram encerradas.</div>'
        : me.user ? `<form data-form="buy" class="panel" style="padding:0;border:0">
          <div class="field"><label for="buyer-name">Nome no ingresso</label><input id="buyer-name" name="name" required autocomplete="name" value="${esc(me.profile?.full_name || '')}"></div>
          <div class="field"><label for="buyer-email">E-mail para contato</label><input id="buyer-email" name="email" type="email" autocomplete="email" value="${esc(me.user.email)}"></div>
          ${ident ? '<div class="holders" id="holders"></div>' : ''}
          ${free ? '' : `<div class="field"><label for="coupon-code">Cupom de desconto</label>
            <div class="row" id="coupon-box"><input id="coupon-code" class="input" autocomplete="off" autocapitalize="characters" placeholder="Se tiver, digite aqui" style="flex:1;min-width:0"><button class="btn" type="button" data-act="coupon">Aplicar</button></div></div>`}
          ${online ? `
          <div class="field"><span class="label">Forma de pagamento</span>
            <div class="paychoice">
              <label><input type="radio" name="method" value="pix" data-change="method" checked><span><b>Pix</b><small data-method-total="pix"></small></span></label>
              <label><input type="radio" name="method" value="card" data-change="method"><span><b>Cartão de crédito</b><small data-method-total="card"></small></span></label>
            </div></div>
          ${maxInst > 1 ? `<div class="field" id="inst-box" hidden><label for="buyer-inst">Parcelas no cartão</label><select id="buyer-inst" name="installments" data-change="inst"><option value="1">À vista</option></select></div>` : ''}
          <div class="field"><label for="buyer-doc">CPF de quem paga</label><input id="buyer-doc" name="document" inputmode="numeric" autocomplete="off" required placeholder="000.000.000-00" data-input="doc"></div>
          <button class="btn primary" id="buy-btn" type="submit" disabled>Ir para o pagamento</button>
          <p class="note">As vagas ficam reservadas por ${num(cfg.reservation_minutes || 15)} minutos enquanto você paga. Os ingressos com QR Code aparecem assim que o pagamento for aprovado.</p>
          <p class="note">Cancelamento: devolução integral em até 7 dias da compra; depois, desconta as taxas. Pedidos até 48 horas antes do evento. Evento cancelado pela organização: devolução integral. <a href="#/ajuda">Saiba mais</a>.</p>`
          : free ? `<button class="btn primary" id="buy-btn" type="submit" disabled>Garantir meu lugar</button>
          <p class="note">Evento gratuito: não há pagamento nem taxa. Seus ingressos com QR Code aparecem na hora e chegam no seu e-mail.</p>`
          : `<button class="btn primary" id="buy-btn" type="submit" disabled>Confirmar pedido</button>
          <p class="note">A reserva fica registrada e os códigos de entrada são emitidos na hora. O pagamento é combinado com quem organiza o evento.</p>`}
        </form>`
        : `<div class="msg info">Entre na sua conta ou crie uma para comprar.</div><button class="btn primary" data-act="login">Entrar para comprar</button>`}
    </div>
  </div>`, {
    inc: b => {
      const t = types.find(x => b.dataset.k.startsWith(x.id + '|'));
      const av = t ? (t.available != null ? Number(t.available) : t.capacity != null && t.sold != null ? t.capacity - t.sold : 10) : 10;
      if (t && inCart(t.id) >= Math.min(av, 10)) return toast(av > 0 ? `Só ${av === 1 ? 'resta 1 ingresso' : `restam ${num(av)} ingressos`} neste lote.` : 'Este lote esgotou.', 'bad');
      if (!canAdd()) return toast(`Limite de ${num(maxBuy)} ingresso(s) por pessoa neste evento.`, 'bad'); cart[b.dataset.k] = (cart[b.dataset.k] || 0) + 1; drawLots(); drawSummary(); drawHolders(); },
    dec: b => { cart[b.dataset.k] = Math.max(0, (cart[b.dataset.k] || 0) - 1); drawLots(); drawSummary(); drawHolders(); },
    'input:hcpf': el => { const d = digits(el.value).slice(0, 11); el.value = d.length === 11 ? fmtDoc('PF', d) : d; },
    'input:phone': el => { el.value = fmtPhone(el.value.slice(0, 16)); },
    login: () => requireLogin(),
    'change:method': el => { method = el.value; if (method !== 'card') inst = 1; drawSummary(); },
    'change:inst': el => { inst = Math.max(1, Math.min(maxInst, Number(el.value) || 1)); drawSummary(); },
    coupon: async () => {
      const box = document.getElementById('coupon-box');
      if (coupon) { coupon = null; box.innerHTML = '<input id="coupon-code" class="input" autocomplete="off" autocapitalize="characters" placeholder="Se tiver, digite aqui" style="flex:1;min-width:0"><button class="btn" type="button" data-act="coupon">Aplicar</button>'; return drawSummary(); }
      const code = document.getElementById('coupon-code').value.trim();
      if (!code) return;
      const { data, error } = await sb.rpc('check_coupon', { p_event: ev.id, p_code: code });
      if (error) return toast(errMsg(error), 'bad');
      coupon = data;
      box.innerHTML = `<span class="chip ok" style="align-self:center">Cupom ${esc(data.code)}: ${data.type === 'percent' ? num(data.value) + '%' : money(data.value) + ' por ingresso'}</span><button class="btn small" type="button" data-act="coupon">Remover</button>`;
      drawSummary();
      if (!lines().discount && lines().count) toast('O cupom foi aplicado, mas não vale para os ingressos escolhidos.', 'bad');
    },
    'input:doc': el => { const d = digits(el.value).slice(0, 14); el.value = d.length === 11 ? fmtDoc('PF', d) : d.length === 14 ? fmtDoc('PJ', d) : d; }
  }, {
    buy: async fd => {
      const c = lines(); if (!c.count) return;
      const doc = digits(fd.get('document'));
      if (online && !(doc.length === 11 ? validCPF(doc) : doc.length === 14 ? validCNPJ(doc) : false)) return toast('CPF inválido. Confira os números.', 'bad');
      const items = c.out.map(l => ({ type_id: l.t.id, kind: l.kind, qty: l.qty }));
      if (ident) {
        for (const it of items) {
          it.holders = Array.from({ length: it.qty }, (_, i) => {
            const h = {};
            const pre = it.type_id + '|' + it.kind + '|' + i + '|';
            [...document.querySelectorAll('#holders input[data-h]')].filter(inp => inp.dataset.h.startsWith(pre)).forEach(inp => {
              const v = inp.value.trim(); if (v) h[inp.dataset.hk] = ['cpf', 'phone'].includes(inp.dataset.hk) ? digits(v) : v;
            });
            return h;
          });
          for (const [i, h] of it.holders.entries()) if (h.cpf && !validCPF(h.cpf)) return toast(`CPF inválido em um dos ingressos (${h.name || 'ingresso ' + (i + 1)}).`, 'bad');
        }
      }
      const { data, error } = await sb.rpc('buy_tickets', { p_event: ev.id, p_items: items, p_buyer_name: String(fd.get('name') || '').trim(), p_buyer_email: String(fd.get('email') || '').trim(), p_method: online ? method : null, p_coupon: coupon ? coupon.code : null, p_installments: online && method === 'card' ? inst : 1 });
      if (error) { toast(errMsg(error), 'bad'); return vEvent(id); }
      if (online) { try { sessionStorage.setItem('doc:' + data, doc); } catch (_) {} }
      go((online ? '#/pagamento/' : '#/pedido/') + data);
    }
  });
  drawLots(); drawSummary(); drawHolders();
}

/* ================= dúvidas frequentes ================= */
const FAQ = [
  ['Como compro um ingresso?', 'Escolha o evento, os lotes e a quantidade, entre na sua conta e pague com Pix ou cartão. As vagas ficam reservadas enquanto você paga.'],
  ['Quais são as formas de pagamento?', 'Pix e cartão de crédito. Alguns eventos aceitam parcelar no cartão; o número máximo de parcelas é definido por quem organiza e aparece na hora de pagar, com o valor de cada parcela.'],
  ['O que é a taxa de serviço?', 'É o valor cobrado pela plataforma pela venda online, mostrado no resumo do pedido antes de pagar. A tarifa do Pix ou do cartão também aparece separada no resumo.'],
  ['Posso desistir da compra?', 'Sim, até 48 horas antes do início do evento. Dentro de 7 dias corridos após a compra, a devolução é integral, com todas as taxas, conforme o art. 49 do Código de Defesa do Consumidor. Depois desse prazo, o reembolso desconta a taxa de serviço e a tarifa do Pix ou do cartão. Com menos de 48 horas para o evento, não há cancelamento pelo comprador.'],
  ['E se o evento for cancelado?', 'Se a organização cancelar o evento, você recebe de volta o valor pago integralmente, incluindo todas as taxas.'],
  ['E se o evento for adiado?', 'A organização avisa a nova data. Se você não puder ir, pode pedir o cancelamento nas mesmas condições de desistência.'],
  ['Onde ficam meus ingressos?', 'Em “Meus ingressos”, assim que o pagamento é aprovado. Cada ingresso tem um QR Code, que é lido na entrada. Cada código vale uma entrada.'],
  ['Comprei meia-entrada. O que preciso levar?', 'O documento que comprova o direito à meia-entrada (Lei 12.933/2013). Ele é conferido na entrada.'],
  ['Dá para usar a Catraca como aplicativo no celular?', 'Sim. Salve o site na tela inicial do celular: ele ganha um ícone e abre em tela cheia, como um app, sem precisar baixar nada da loja. Veja o passo a passo em “Instalar o app”, no fim desta página.'],
  ['O prazo para pagar acabou. E agora?', 'As vagas voltam para a venda e a cobrança é cancelada. Se ainda houver ingressos, faça um novo pedido.'],
];
function vHelp() {
  mount(`<div class="page-head"><div><div class="eyebrow">Ajuda</div><h1>Dúvidas frequentes</h1>
      <p>Compras, pagamentos, cancelamentos e ingressos.</p></div></div>
    <div class="panel medium" style="width:100%">${FAQ.map(([q, a]) => `<details><summary><b>${esc(q)}</b></summary><p>${esc(a)}</p></details>`).join('')}</div>
    <p style="margin-top:16px"><a class="btn" href="#/app">📱 Instalar o app no celular</a></p>
    <p class="note"><a href="termos.html">Termos de uso</a> · <a href="privacidade.html">Política de privacidade</a></p>`);
}

/* ================= instalar como app ================= */
let installPrompt = null;   // Android/Chrome: o navegador oferece instalar direto
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if (location.hash === '#/app') vInstall(); });
window.addEventListener('appinstalled', () => { installPrompt = null; if (location.hash === '#/app') vInstall(); });
function vInstall() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const android = `<div class="panel" style="flex:1;min-width:260px">
      <h2>Android</h2>
      ${installPrompt ? `<p><button class="btn primary" data-act="install">Instalar agora</button></p><p class="note">Ou, se preferir, pelo menu do navegador:</p>` : ''}
      <ol class="steps">
        <li>Abra o site no <b>Chrome</b>.</li>
        <li>Toque nos <b>três pontinhos</b> (⋮), no canto de cima, à direita.</li>
        <li>Toque em <b>Adicionar à tela inicial</b> (em alguns celulares aparece <b>Instalar app</b>).</li>
        <li>Confirme em <b>Instalar</b> ou <b>Adicionar</b>.</li>
      </ol>
      <p class="note">No navegador da Samsung: toque no menu (☰) e depois em <b>Adicionar página a</b> → <b>Tela inicial</b>.</p></div>`;
  const iphone = `<div class="panel" style="flex:1;min-width:260px">
      <h2>iPhone</h2>
      <ol class="steps">
        <li>Abra o site no <b>Safari</b>.</li>
        <li>Toque no botão <b>Compartilhar</b> (o quadrado com uma seta para cima), na barra de baixo.</li>
        <li>Role as opções e toque em <b>Adicionar à Tela de Início</b>.</li>
        <li>Toque em <b>Adicionar</b>, no canto de cima.</li>
      </ol>
      <p class="note">Em outros navegadores do iPhone, como o Chrome, o botão Compartilhar fica na barra de endereço.</p></div>`;
  mount(`<div class="page-head"><div><div class="eyebrow">Ajuda</div><h1>Instalar o app</h1>
      <p>Salve a Catraca na tela inicial do celular: ela ganha um ícone e abre em tela cheia, como um aplicativo. Não precisa baixar nada da loja e os ingressos ficam a um toque.</p></div></div>
    ${installed ? '<div class="msg ok" style="margin-bottom:16px">Você já está usando a Catraca como app neste aparelho.</div>' : ''}
    <div class="row" style="align-items:stretch;gap:16px;flex-wrap:wrap">${ios ? iphone + android : android + iphone}</div>
    <p style="margin-top:16px"><a href="#/ajuda">← Voltar para as dúvidas</a></p>`, {
    install: async () => {
      if (!installPrompt) return;
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      installPrompt = null;
      if (outcome === 'accepted') toast('Pronto! A Catraca está na sua tela inicial.');
      vInstall();
    }
  });
}

function passList(tickets) {
  return `<div class="passes">${[...(tickets || [])].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).map(t => `
    <div class="pass ${t.checked_in_at ? 'used' : ''}">
      <button class="qr" type="button" data-zoom="${esc(t.code)}" aria-label="Ampliar QR Code do ingresso ${esc(t.code)}"><span data-qr="${esc(t.code)}"></span></button>
      <div class="pass-info"><div class="code">${esc(t.code)}</div>${t.holder_name ? `<div><b>${esc(t.holder_name)}</b></div>` : ''}<div class="note">${esc(t.type_name)}${t.kind === 'meia' ? ' · Meia-entrada (leve documento)' : ''}</div>
      ${t.checked_in_at ? `<span class="chip">Utilizado ${esc(fmtShort(t.checked_in_at))}</span>` : '<span class="chip ok">Válido · toque no QR para ampliar</span>'}</div>
    </div>`).join('')}</div>`;
}

const ORDER_FIELDS = 'id,event_id,code,status,expires_at,payment_method,subtotal,fee,payment_fee,total,created_at,buyer_name,events(id,name,starts_at,venue,city),tickets(code,type_name,kind,checked_in_at,holder_name)';
const ORDER_STATUS = {
  pending: ['Aguardando pagamento', ''], confirmed: ['Pago', 'ok'], expired: ['Reserva expirada', 'bad'], canceled: ['Cancelado', 'bad'],
  refunded: ['Estornado', 'bad'], refund_needed: ['Pago fora do prazo · devolução pendente', 'bad']
};
const statusChip = s => { const [t, k] = ORDER_STATUS[s] || [s, '']; return `<span class="chip ${k}">${esc(t)}</span>`; };

async function vOrder(id) {
  loading();
  const o = must(await sb.from('orders').select(ORDER_FIELDS).eq('id', id).maybeSingle());
  if (!o) return vMessage('Pedido não encontrado', 'Confira em “Meus ingressos”.');
  if (o.status !== 'confirmed') return go('#/pagamento/' + id);
  mount(`<div class="panel medium" style="width:100%">
    <div class="msg ok">Pedido ${esc(o.code)} confirmado. Mostre os códigos abaixo na entrada.</div>
    <div class="row between"><h2>${esc(o.events?.name)}</h2><span class="note">${esc(fmtLong(o.events?.starts_at))}</span></div>
    <p class="note">Em nome de <b>${esc(o.buyer_name)}</b> · ${esc(o.events?.venue || '')} · Total ${money(o.total)}</p>
    ${passList(o.tickets)}
    <div class="row"><a class="btn" href="#/meus-ingressos">Ver todos os meus ingressos</a><a class="btn" href="#/evento/${esc(o.events?.id)}">Comprar mais</a></div>
    ${shareBlock(o)}
  </div>`, shareActions(o));
  drawQRs();
}

/* ================= cartão para compartilhar ================= */
// Desenhado no próprio aparelho (canvas). Nunca leva QR Code nem código do ingresso.
const SC = { blue: '#3346F0', deep: '#2433C7', ink: '#121A33', muted: '#59627E', stub: '#FFC23D', onStub: '#2A1F00', white: '#FFFFFF' };
const SC_DISPLAY = '"Bricolage Grotesque", "Inter", system-ui, sans-serif';
const SC_BODY = '"Inter", system-ui, sans-serif';

async function scFonts() {
  try { await Promise.all([`800 120px ${SC_DISPLAY}`, `600 40px ${SC_DISPLAY}`, `500 36px ${SC_BODY}`, `600 36px ${SC_BODY}`].map(f => document.fonts.load(f))); } catch (_) {}
}
// Quebra o texto em até maxLines linhas, diminuindo a fonte até caber
function scFit(ctx, text, font, size, minSize, maxW, maxLines) {
  for (let s = size; s >= minSize; s -= 4) {
    ctx.font = font(s);
    const words = String(text).split(/\s+/), lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= maxLines && lines.every(l => ctx.measureText(l).width <= maxW)) return { size: s, lines };
  }
  ctx.font = font(minSize);
  let one = String(text);
  while (one.length > 3 && ctx.measureText(one + '…').width > maxW) one = one.slice(0, -1);
  return { size: minSize, lines: [one + '…'] };
}
// Bilhete com entalhes nas duas pontas da linha picotada (vertical ou horizontal)
function scTicket(ctx, x, y, w, h, r, cut, notch, vertical) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  if (vertical) { ctx.lineTo(cut - notch, y); ctx.arc(cut, y, notch, Math.PI, 0, true); }
  ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
  if (!vertical) { ctx.lineTo(x + w, cut - notch); ctx.arc(x + w, cut, notch, -Math.PI / 2, Math.PI / 2, true); }
  ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  if (vertical) { ctx.lineTo(cut + notch, y + h); ctx.arc(cut, y + h, notch, 0, Math.PI, true); }
  ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
  if (!vertical) { ctx.lineTo(x, cut + notch); ctx.arc(x, cut, notch, Math.PI / 2, -Math.PI / 2, true); }
  ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function scLogo(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 24, s / 24);
  ctx.fillStyle = SC.white; ctx.beginPath(); ctx.roundRect(0, 0, 24, 24, 6); ctx.fill();
  ctx.strokeStyle = SC.blue; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z'));
  ctx.setLineDash([2, 2.2]); ctx.stroke(new Path2D('M14 7v10'));
  ctx.restore();
}

async function drawShareCard(o, format = 'square') {
  await scFonts();
  const story = format === 'story', W = 1080, H = story ? 1920 : 1080;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const ev = o.events || {}, d = new Date(ev.starts_at);
  const wd = d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').toUpperCase();
  const day = d.toLocaleDateString('pt-BR', { day: '2-digit' });
  const mon = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').toUpperCase();
  const hour = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const first = String(o.buyer_name || '').trim().split(/\s+/)[0] || '';
  const place = [ev.venue, ev.city].filter(Boolean).join(' · ');

  // Fundo: azul com uma "catraca" girando em linhas finas
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, SC.blue); g.addColorStop(1, SC.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(W * 0.92, story ? 330 : 150); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 18; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, story ? 420 : 300); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fill();
  ctx.restore();

  const M = 72; // margem
  // Marca
  scLogo(ctx, M, story ? 120 : 64, 52);
  ctx.fillStyle = SC.white; ctx.font = `700 38px ${SC_DISPLAY}`; ctx.textBaseline = 'middle';
  ctx.fillText('Catraca', M + 68, (story ? 120 : 64) + 27);

  // Título
  ctx.textBaseline = 'alphabetic';
  const hy = story ? 560 : 268, hs = story ? 176 : 148;
  ctx.font = `800 ${hs}px ${SC_DISPLAY}`; ctx.fillStyle = SC.white;
  const t1 = 'Tô dentro'; ctx.fillText(t1, M - 4, hy);
  ctx.fillStyle = SC.stub; ctx.fillText('.', M - 4 + ctx.measureText(t1).width, hy);
  ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.font = `500 ${story ? 44 : 38}px ${SC_BODY}`;
  ctx.fillText(first ? `${first} garantiu o ingresso para` : 'Ingresso garantido para', M, hy + (story ? 84 : 66));

  // Bilhete
  const tx = M, tw = W - 2 * M, ty = story ? 740 : 384, th = story ? 820 : 470;
  const stubW = 262, cut = story ? ty + th - 250 : tx + tw - stubW;
  ctx.save();
  ctx.shadowColor = 'rgba(8,12,60,0.35)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  scTicket(ctx, tx, ty, tw, th, 30, cut, 28, !story);
  ctx.fillStyle = SC.white; ctx.fill();
  ctx.restore();
  // canhoto amarelo
  ctx.save(); scTicket(ctx, tx, ty, tw, th, 30, cut, 28, !story); ctx.clip();
  ctx.fillStyle = SC.stub;
  if (story) ctx.fillRect(tx, cut, tw, ty + th - cut); else ctx.fillRect(cut, ty, tx + tw - cut, th);
  ctx.restore();
  // picote
  ctx.save(); ctx.strokeStyle = 'rgba(42,31,0,0.35)'; ctx.lineWidth = 4; ctx.setLineDash([14, 12]);
  ctx.beginPath(); if (story) { ctx.moveTo(tx + 40, cut); ctx.lineTo(tx + tw - 40, cut); } else { ctx.moveTo(cut, ty + 40); ctx.lineTo(cut, ty + th - 40); } ctx.stroke();
  ctx.restore();

  // Conteúdo do bilhete
  const px = tx + 52, pw = (story ? tw : cut - tx) - 104;
  ctx.fillStyle = SC.muted; ctx.font = `600 30px ${SC_BODY}`; ctx.fillText('EVENTO', px, ty + 82);
  const fit = scFit(ctx, ev.name || 'Evento', s => `800 ${s}px ${SC_DISPLAY}`, story ? 96 : 76, 44, pw, story ? 4 : 3);
  ctx.fillStyle = SC.ink; ctx.font = `800 ${fit.size}px ${SC_DISPLAY}`;
  let ly = ty + 82 + fit.size * 1.12;
  for (const l of fit.lines) { ctx.fillText(l, px, ly); ly += fit.size * 1.08; }
  if (place) {
    const pf = scFit(ctx, place, s => `500 ${s}px ${SC_BODY}`, 34, 26, pw, 2);
    ctx.fillStyle = SC.muted; ctx.font = `500 ${pf.size}px ${SC_BODY}`;
    ly = story ? Math.max(ly + 14, cut - 64 - (pf.lines.length - 1) * pf.size * 1.3) : ly + 14;
    for (const l of pf.lines) { ctx.fillText(l, px, ly); ly += pf.size * 1.3; }
  }
  // Data no canhoto
  ctx.fillStyle = SC.onStub; ctx.textAlign = 'center';
  if (story) {
    const cy = cut + (ty + th - cut) / 2;
    ctx.font = `800 120px ${SC_DISPLAY}`; const dw = ctx.measureText(day).width;
    ctx.font = `700 44px ${SC_DISPLAY}`; const side = Math.max(ctx.measureText(`${wd} · ${mon}`).width, ctx.measureText(hour).width);
    const total = dw + 36 + side, sx = W / 2 - total / 2;
    ctx.textAlign = 'left'; ctx.font = `800 120px ${SC_DISPLAY}`; ctx.fillText(day, sx, cy + 42);
    ctx.font = `700 44px ${SC_DISPLAY}`; ctx.fillText(`${wd} · ${mon}`, sx + dw + 36, cy - 6);
    ctx.font = `500 40px ${SC_BODY}`; ctx.fillText(hour, sx + dw + 36, cy + 46);
  } else {
    const cx = cut + (tx + tw - cut) / 2, cy = ty + th / 2;
    ctx.font = `700 40px ${SC_DISPLAY}`; ctx.fillText(wd, cx, cy - 96);
    ctx.font = `800 132px ${SC_DISPLAY}`; ctx.fillText(day, cx, cy + 34);
    ctx.font = `700 40px ${SC_DISPLAY}`; ctx.fillText(mon, cx, cy + 90);
    ctx.font = `500 36px ${SC_BODY}`; ctx.fillText(hour, cx, cy + 150);
  }
  ctx.textAlign = 'left';

  // Rodapé
  const fy = story ? 1720 : 980;
  ctx.fillStyle = SC.white; ctx.font = `700 ${story ? 54 : 44}px ${SC_DISPLAY}`;
  ctx.fillText('Vem também?', M, fy);
  ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.font = `500 ${story ? 38 : 32}px ${SC_BODY}`;
  ctx.fillText('Ingressos na Catraca', M, fy + (story ? 58 : 48));
  // seta
  ctx.save(); ctx.translate(W - M - 44, fy - (story ? 8 : 4)); ctx.fillStyle = SC.stub;
  ctx.beginPath(); ctx.arc(0, 0, story ? 48 : 40, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = SC.onStub; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(16, 0); ctx.moveTo(4, -13); ctx.lineTo(17, 0); ctx.lineTo(4, 13); ctx.stroke();
  ctx.restore();
  return cv;
}

const canvasBlob = cv => new Promise(r => cv.toBlob(r, 'image/png'));
function shareBlock(o) {
  const link = `${BASE_URL}#/evento/${o.events?.id}`;
  return `<div class="share-box">
    <div><h3 style="margin:0">Conte para a galera</h3><p class="note" style="margin:4px 0 0">Um cartão para o status, stories ou grupo. Ele não mostra o QR Code: seus ingressos continuam só com você.</p></div>
    <div class="subtabs" role="tablist"><a href="#" data-act="share-fmt" data-fmt="square" aria-current="page">Quadrado</a><a href="#" data-act="share-fmt" data-fmt="story">Stories</a></div>
    <div class="share-prev"><img id="share-img" alt="Cartão para compartilhar"></div>
    <div class="field"><label for="share-link">Link da página do evento (vai junto com o cartão)</label>
      <div class="row"><input id="share-link" class="input mono" readonly value="${esc(link)}" style="flex:1;min-width:0" data-act="share-select"><button class="btn" type="button" data-act="share-copy">Copiar link</button></div></div>
    <div class="row" style="flex-wrap:wrap">
      <button class="btn primary" type="button" data-act="share-native" id="share-native" hidden>Compartilhar</button>
      <button class="btn" type="button" data-act="share-wa">WhatsApp</button>
      <button class="btn" type="button" data-act="share-dl">Baixar imagem</button>
    </div>
    <p class="note" style="margin:0">Nos stories do Instagram, o link não vai sozinho: use o adesivo <b>Link</b> e cole o link do evento. Ao baixar a imagem, o link já fica copiado.</p></div>`;
}
function shareActions(o) {
  let fmt = 'square', cv = null;
  const fname = () => `catraca-${(o.events?.name || 'evento').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${fmt}.png`;
  const link = `${BASE_URL}#/evento/${o.events?.id}`;
  const when = o.events?.starts_at ? new Date(o.events.starts_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : '';
  const text = `Tô dentro! Vou no ${o.events?.name}${when ? ' em ' + when : ''}. Garanta o seu: ${link}`;
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(link); return true; }
    catch (_) { const el = document.getElementById('share-link'); if (el) { el.select(); try { return document.execCommand('copy'); } catch (_) {} } return false; }
  };
  const render = async () => {
    cv = await drawShareCard(o, fmt);
    const img = document.getElementById('share-img'); if (img) { img.src = cv.toDataURL('image/png'); img.dataset.fmt = fmt; }
    const file = new File([await canvasBlob(cv)], fname(), { type: 'image/png' });
    const nb = document.getElementById('share-native');
    if (nb) nb.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  };
  setTimeout(render, 0);
  return {
    'share-fmt': async b => {
      fmt = b.dataset.fmt;
      document.querySelectorAll('[data-act="share-fmt"]').forEach(a => { if (a === b) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      await render();
    },
    'share-native': async () => {
      const file = new File([await canvasBlob(cv)], fname(), { type: 'image/png' });
      await copyLink();   // se o app de destino ignorar o texto (ex.: stories), o link está copiado para colar
      try { await navigator.share({ files: [file], text, title: o.events?.name || 'Catraca' }); }
      catch (e) { if (e?.name !== 'AbortError') toast('Não deu para abrir o compartilhamento. Use “Baixar imagem”.', 'bad'); }
    },
    'share-copy': async () => { const ok = await copyLink(); toast(ok ? 'Link do evento copiado.' : 'Não deu para copiar. Selecione o link e copie.', ok ? 'ok' : 'bad'); },
    'share-select': el => el.select(),
    'share-wa': async () => {
      // No celular, manda a imagem direto pelo menu de compartilhar; sem isso, abre o WhatsApp com o texto e o link
      const file = new File([await canvasBlob(cv)], fname(), { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await copyLink();
        try { await navigator.share({ files: [file], text, title: o.events?.name || 'Catraca' }); return; } catch (e) { if (e?.name === 'AbortError') return; }
      }
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
    },
    'share-dl': async () => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(await canvasBlob(cv)); a.download = fname();
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast(await copyLink() ? 'Imagem baixada. O link do evento foi copiado: cole junto com a imagem.' : 'Imagem baixada. Copie o link do evento acima para mandar junto.');
    }
  };
}

async function invokeFn(name, body) {
  const { data, error } = await sb.functions.invoke(name, { body });
  if (!error) return data;
  let msg = '';
  try { msg = (await error.context?.json())?.error || ''; } catch (_) {}
  throw new Error(msg || 'Não foi possível falar com o serviço de pagamento. Tente de novo em instantes.');
}

async function vPay(id) {
  loading();
  const FIELDS = 'id,code,status,expires_at,payment_method,installments,subtotal,discount,coupon_code,fee,payment_fee,total,provider_data,events(id,name,starts_at)';
  let o = must(await sb.from('orders').select(FIELDS).eq('id', id).maybeSingle());
  if (!o) return vMessage('Pedido não encontrado', 'Confira em “Meus ingressos”.');
  if (o.status === 'confirmed') return go('#/pedido/' + id);
  let timer = null, poll = null;
  teardown = () => { clearInterval(timer); clearInterval(poll); };
  const head = `<div><a class="linkbtn" href="#/evento/${esc(o.events?.id)}">← ${esc(o.events?.name)}</a></div>`;
  if (o.status !== 'pending') {
    return mount(head + `<div class="panel medium" style="width:100%">${statusChip(o.status)}
      <h2>${o.status === 'expired' ? 'O prazo para pagar acabou' : o.status === 'refund_needed' ? 'Pagamento recebido depois do prazo' : 'Pedido sem pagamento'}</h2>
      <p class="note">${o.status === 'expired' ? 'As vagas voltaram para a venda. Faça um novo pedido se ainda houver ingressos.' : o.status === 'refund_needed' ? 'Os ingressos esgotaram antes de o pagamento chegar. A organização vai devolver o valor.' : 'Este pedido foi cancelado ou estornado.'}</p>
      <a class="btn primary" href="#/evento/${esc(o.events?.id)}">Voltar ao evento</a></div>`);
  }
  const card = o.payment_method === 'card';
  const summary = `<div class="sum"><div><span>Ingressos</span><span>${money(o.subtotal)}</span></div>${Number(o.discount) ? `<div style="color:var(--ok)"><span>Cupom ${esc(o.coupon_code)}</span><span>−${money(o.discount)}</span></div>` : ''}<div class="note"><span>Taxa de serviço</span><span>${money(o.fee)}</span></div>
    ${Number(o.payment_fee) ? `<div class="note"><span>Taxa do ${card ? 'cartão' : 'Pix'}</span><span>${money(o.payment_fee)}</span></div>` : ''}
    <div class="total"><span>Total</span><span>${money(o.total)}</span></div>
    ${card && o.installments > 1 ? `<div class="note"><span>Em ${o.installments}× no cartão</span><span>${fmtParcelas(Number(o.total), o.installments)}</span></div>` : ''}</div>`;
  const tick = () => {
    const el = document.getElementById('countdown'); if (!el) return;
    const ms = new Date(o.expires_at).getTime() - Date.now();
    if (ms <= 0) { el.textContent = 'Prazo encerrado'; clearInterval(timer); return; }
    el.textContent = `${Math.floor(ms / 60000)}:${pad(Math.floor(ms / 1000) % 60)}`;
  };
  const drawPayment = p => {
    const box = document.getElementById('paybox');
    if (!p) return;
    if (p.pix) {
      box.innerHTML = `<div class="pixbox"><img alt="QR Code Pix para pagamento" src="data:image/png;base64,${esc(p.pix.qrImage)}"></div>
        <p class="note">Abra o app do seu banco, escolha <b>Pix → Ler QR Code</b> ou use o código "copia e cola":</p>
        <div class="row"><input class="input mono" id="pix-code" readonly value="${esc(p.pix.payload)}" aria-label="Código Pix copia e cola" style="flex:1;min-width:0"><button class="btn" type="button" data-act="copy">Copiar código</button></div>`;
    } else if (p.checkout_url && /^https:\/\//.test(p.checkout_url)) {
      box.innerHTML = `<p>O pagamento com cartão acontece na página segura do meio de pagamento.</p>
        <a class="btn primary" href="${esc(p.checkout_url)}" target="_blank" rel="noopener">Pagar com cartão</a>
        <p class="note">Depois de pagar, volte para esta aba. Os ingressos aparecem aqui sozinhos.</p>`;
    }
  };
  const start = async doc => {
    document.getElementById('paybox').innerHTML = '<p class="note">Gerando a cobrança…</p>';
    try {
      const r = await invokeFn('checkout', { order_id: id, document: doc });
      if (r.status && r.status !== 'pending') return vPay(id);
      drawPayment(r.payment);
    } catch (e) { document.getElementById('paybox').innerHTML = `<div class="msg bad">${esc(e.message)}</div>${docForm}`; }
  };
  const docForm = `<form data-form="doc" class="row"><input class="input" name="document" inputmode="numeric" placeholder="CPF de quem paga" aria-label="CPF de quem paga" required style="flex:1;min-width:0"><button class="btn primary" type="submit">Gerar pagamento</button></form>`;
  mount(head + `<div class="detail">
    <div class="panel"><div class="row between"><h2>${card ? 'Pagamento com cartão' : 'Pague com Pix'}</h2><span class="chip">Pedido ${esc(o.code)}</span></div>
      <div class="msg info">Reserva válida por <b id="countdown">--:--</b>. Depois disso as vagas voltam para a venda.</div>
      <div id="paybox"></div>
      <p class="note" id="wait">Aguardando a confirmação do pagamento… esta página atualiza sozinha.</p>
    </div>
    <div class="panel"><h2>${esc(o.events?.name)}</h2><p class="note">${esc(fmtLong(o.events?.starts_at))}</p>${summary}</div>
  </div>`, {
    copy: async () => {
      const el = document.getElementById('pix-code');
      try { await navigator.clipboard.writeText(el.value); toast('Código Pix copiado.'); } catch (_) { el.select(); toast('Selecione e copie o código.'); }
    }
  }, {
    doc: async fd => {
      const d = digits(fd.get('document'));
      if (!(d.length === 11 ? validCPF(d) : d.length === 14 ? validCNPJ(d) : false)) return toast('CPF inválido. Confira os números.', 'bad');
      await start(d);
    }
  });
  tick(); timer = setInterval(tick, 1000);
  if (o.provider_data) drawPayment(o.provider_data);
  else {
    let doc = ''; try { doc = sessionStorage.getItem('doc:' + id) || ''; } catch (_) {}
    if (doc) start(doc); else document.getElementById('paybox').innerHTML = docForm;
  }
  poll = setInterval(async () => {
    const { data } = await sb.from('orders').select('status').eq('id', id).maybeSingle();
    if (data && data.status !== 'pending') { clearInterval(poll); clearInterval(timer); if (data.status === 'confirmed') toast('Pagamento aprovado!'); vPay(id); }
    else if (new Date(o.expires_at).getTime() < Date.now() - 5000) { await sb.rpc('release_expired', { p_event: null }); }
  }, 4000);
}

/* ================= convites ================= */
// Link secreto do lote de convidados: quem tem o link pega o próprio ingresso (um por conta)
async function vInvite(code) {
  loading();
  const { data: inv, error } = await sb.rpc('invite_info', { p_code: code || '' });
  if (error) return vMessage('Convite indisponível', errMsg(error));
  if (!inv) return vMessage('Convite indisponível', 'Este convite não existe, foi desativado ou o evento já aconteceu.');
  const head = `<div class="panel narrow"><div class="eyebrow">Convite</div><h1 style="font-size:1.8rem">${esc(inv.event)}</h1>
    <p class="note">${esc(fmtLong(inv.starts_at))} · ${esc(inv.venue || '')}${inv.city ? ', ' + esc(inv.city) : ''}</p>`;
  if (!me.user) return mount(head + `<div class="msg info">Você recebeu um convite (${esc(inv.lot)}). Entre ou crie sua conta para pegar o seu ingresso.</div>
      <button class="btn primary" data-act="login">Entrar para pegar o convite</button></div>`, { login: () => requireLogin() });
  if (inv.claimed) return mount(head + `<div class="msg ok">Você já pegou o seu convite para este evento.</div><a class="btn primary" href="#/meus-ingressos">Ver meus ingressos</a></div>`);
  if (!(inv.left > 0)) return mount(head + `<div class="msg bad">Os convites deste link acabaram. Fale com quem te convidou.</div></div>`);
  mount(head + `<form data-form="claim" class="panel" style="padding:0;border:0">
      <div class="field"><label for="g-name">Nome no ingresso</label><input id="g-name" name="name" required autocomplete="name" value="${esc(me.profile?.full_name || '')}"></div>
      <button class="btn primary" type="submit">Pegar meu convite</button>
      <p class="note">Convite gratuito (${esc(inv.lot)}). O ingresso com QR Code aparece na hora e chega no seu e-mail.</p></form></div>`, {}, {
    claim: async fd => {
      const { data, error } = await sb.rpc('claim_invite', { p_code: code, p_name: String(fd.get('name') || '').trim() });
      if (error) { toast(errMsg(error), 'bad'); return vInvite(code); }
      go('#/pedido/' + data);
    }
  });
}

// Ingresso de convidado pelo link do e-mail, sem precisar de conta
async function vGuestTicket(token) {
  loading();
  const { data: g, error } = await sb.rpc('guest_ticket', { p_token: token });
  if (error || !g) return vMessage('Ingresso não encontrado', 'O convite pode ter sido cancelado. Fale com quem te convidou.');
  mount(`<div class="panel medium" style="width:100%">
    <div class="msg ok">Convite ${esc(g.code)} confirmado. Mostre os códigos abaixo na entrada.</div>
    <div class="row between"><h2>${esc(g.event?.name)}</h2><span class="note">${esc(fmtLong(g.event?.starts_at))}</span></div>
    <p class="note">Em nome de <b>${esc(g.buyer_name)}</b> · ${esc(g.event?.venue || '')}</p>
    ${passList(g.tickets)}
    <p class="note">Guarde este link: ele é o seu acesso ao ingresso. Não compartilhe, porque cada código vale uma entrada.</p>
  </div>`);
  drawQRs();
}

async function vMyTickets(sub) {
  loading();
  const mail = String(me.user.email || '').toLowerCase();
  // Convites que o próprio organizador emitiu para outras pessoas não entram na carteira dele
  const all = must(await sb.from('orders').select(ORDER_FIELDS).eq('buyer_id', me.user.id)
    .or(`issued_by.is.null,issued_by.neq.${me.user.id},buyer_email.eq.${mail}`).order('created_at', { ascending: false }));
  const live = o => o.status === 'confirmed' || o.status === 'refund_needed' || (o.status === 'pending' && new Date(o.expires_at) > new Date());
  const active = all.filter(live), closed = all.filter(o => !live(o));
  const head = (t, p) => `<div class="page-head"><div><div class="eyebrow">Carteira</div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`;

  // Pedidos cancelados, vencidos e devolvidos
  if (sub === 'cancelados') {
    return mount(`<div><a class="linkbtn" href="#/meus-ingressos">← Meus ingressos</a></div>` + head('Pedidos cancelados', 'Pedidos cancelados, devolvidos ou que venceram sem pagamento. Eles não têm ingressos válidos.')
      + (closed.length ? `<div class="panel"><div class="tablewrap"><table><thead><tr><th>Evento</th><th>Pedido</th><th>Data</th><th class="num">Valor</th><th>Situação</th></tr></thead><tbody>
        ${closed.map(o => `<tr><td><b>${esc(o.events?.name || 'Evento fora do ar')}</b>${o.events?.starts_at ? `<br><span class="note">${esc(fmtShort(o.events.starts_at))}</span>` : ''}</td><td class="mono">${esc(o.code)}</td><td>${esc(fmtShort(o.created_at))}</td><td class="num">${money(o.total)}</td><td>${statusChip(o.status)}</td></tr>`).join('')}
        </tbody></table></div></div>` : '<div class="empty"><h2>Nenhum pedido cancelado</h2><p>Tudo certo por aqui.</p></div>'));
  }

  // Agrupa por evento
  const byEv = new Map();
  // Evento que saiu do ar (despublicado) continua na carteira, com os ingressos
  for (const o of active) { const k = o.events?.id || o.event_id || 'x'; if (!byEv.has(k)) byEv.set(k, { ev: o.events || { id: k, name: 'Evento fora do ar', starts_at: o.created_at }, orders: [] }); byEv.get(k).orders.push(o); }
  const groups = [...byEv.values()];
  const past = g => isPast(g.ev);
  const cancBtn = closed.length ? `<p style="margin-top:8px"><a class="btn" href="#/meus-ingressos/cancelados">Ver pedidos cancelados (${num(closed.length)})</a></p>` : '';

  // Um evento aberto: ingressos já à vista e as opções
  if (sub) {
    const g = groups.find(x => x.ev.id === sub);
    if (!g) return go('#/meus-ingressos');
    const ev = g.ev, d = new Date(ev.starts_at);
    const tks = g.orders.filter(o => o.status === 'confirmed').flatMap(o => o.tickets || []);
    const place = [ev.venue, ev.city].filter(Boolean).join(', ');
    const maps = place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : '';
    const firstOk = g.orders.find(o => o.status === 'confirmed');
    mount(`<div><a class="linkbtn" href="#/meus-ingressos">← Meus ingressos</a></div>
      <div class="page-head"><div><div class="chips">${past(g) ? '<span class="chip">Encerrado</span>' : '<span class="chip ok">Próximo</span>'}<span class="chip">${num(tks.length)} ingresso${tks.length === 1 ? '' : 's'}</span></div>
        <h1 style="margin-top:8px">${esc(ev.name)}</h1><p>${esc(fmtLong(ev.starts_at))}${place ? ' · ' + esc(place) : ''}</p></div></div>
      <div class="row" style="flex-wrap:wrap;margin-bottom:16px">
        ${maps ? `<a class="btn" href="${maps}" target="_blank" rel="noopener">📍 Como chegar</a>` : ''}
        ${past(g) ? '' : `<button class="btn" type="button" data-act="ics">📅 Adicionar à agenda</button>`}
        ${firstOk && !past(g) ? `<a class="btn" href="#/pedido/${esc(firstOk.id)}">📣 Compartilhar</a>` : ''}
        <a class="btn" href="#/evento/${esc(ev.id)}">Página do evento</a>
      </div>
      ${g.orders.map(o => `<div class="panel">
        <div class="row between"><h2 style="font-size:1.1rem;margin:0">Pedido <span class="mono">${esc(o.code)}</span></h2><span class="row">${o.status !== 'confirmed' ? statusChip(o.status) : ''}<span class="note">${money(o.total)} · ${esc(fmtShort(o.created_at))}</span></span></div>
        ${o.status === 'confirmed' ? passList(o.tickets)
          : o.status === 'pending' ? `<a class="btn primary" href="#/pagamento/${esc(o.id)}">Concluir pagamento</a>`
          : '<p class="note">O pagamento chegou depois de os ingressos esgotarem. A organização vai devolver o valor.</p>'}
        ${o.status === 'confirmed' ? `<p><a class="linkbtn" href="#/pedido/${esc(o.id)}">Ver detalhes do pedido</a></p>` : ''}</div>`).join('')}
      <p class="note">Cada código vale uma entrada. Depois de validado na porta, o ingresso aparece como utilizado.</p>`, {
      ics: () => {
        const t = x => new Date(x).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
        const e = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
        const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Catraca//PT-BR', 'BEGIN:VEVENT', `UID:${ev.id}@catraca`, `DTSTAMP:${t(Date.now())}`,
          `DTSTART:${t(ev.starts_at)}`, `DTEND:${t(d.getTime() + 3 * 3600e3)}`, `SUMMARY:${e(ev.name)}`, `LOCATION:${e(place)}`,
          `DESCRIPTION:${e('Seus ingressos: ' + BASE_URL + '#/meus-ingressos/' + ev.id)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'evento.ics';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
    });
    drawQRs();
    return;
  }

  // Lista de eventos
  if (!groups.length) return mount(head('Meus ingressos') + `<div class="empty"><h2>Você ainda não tem ingressos</h2><p>Escolha um evento na programação.</p><a class="btn primary" href="#/">Ver eventos</a></div>` + cancBtn);
  const card = g => {
    const ev = g.ev, d = new Date(ev.starts_at);
    const tks = g.orders.filter(o => o.status === 'confirmed').flatMap(o => o.tickets || []);
    const used = tks.filter(t => t.checked_in_at).length;
    const pend = g.orders.some(o => o.status === 'pending'), refund = g.orders.some(o => o.status === 'refund_needed');
    return `<a class="ticket" href="#/meus-ingressos/${esc(ev.id)}">
      <div class="stub"><span class="dow">${esc(d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''))}</span><span class="day">${pad(d.getDate())}</span><span class="mon">${esc(d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''))}</span><span class="hr">${esc(d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }))}</span></div>
      <div class="tbody">${pend || refund || past(g) ? `<div class="chips">${pend ? '<span class="chip bad">Pagamento pendente</span>' : ''}${refund ? '<span class="chip bad">Devolução em andamento</span>' : ''}${past(g) ? '<span class="chip">Encerrado</span>' : ''}</div>` : ''}
        <h3>${esc(ev.name)}</h3><div class="meta">${esc(ev.venue || '')}${ev.city ? ' · ' + esc(ev.city) : ''}</div>
        <div class="tfoot"><div class="from">${used ? `${num(used)} já utilizado${used === 1 ? '' : 's'}` : 'seus ingressos'}<strong>${num(tks.length)} ingresso${tks.length === 1 ? '' : 's'}</strong></div><span class="btn small">Abrir</span></div></div></a>`;
  };
  const next = groups.filter(g => !past(g)).sort((a, b) => String(a.ev.starts_at).localeCompare(String(b.ev.starts_at))), done = groups.filter(past);
  mount(head('Meus ingressos', 'Toque num evento para ver os ingressos com QR Code.')
    + (next.length ? `<h2>Próximos</h2><div class="grid">${next.map(card).join('')}</div>` : '')
    + (done.length ? `<h2 style="margin-top:24px">Já aconteceram</h2><div class="grid">${done.map(card).join('')}</div>` : '')
    + cancBtn);
}

/* ================= login ================= */
// Login com Google pelo botão oficial (Google Identity Services): a tela do Google mostra o
// domínio do site. O token volta para o Supabase com signInWithIdToken. Se o botão não carregar,
// aparece o botão comum (que passa pelo endereço do Supabase).
let gsiLoad = null;
const loadGsi = () => gsiLoad ||= new Promise((ok, fail) => {
  if (window.google?.accounts?.id) return ok();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => ok(); s.onerror = fail;
  document.head.appendChild(s);
  setTimeout(() => fail(new Error('timeout')), 8000);
});
async function googleButton() {
  const box = document.getElementById('gsi-btn'), fb = document.getElementById('google-fallback');
  if (!box || !CFG.GOOGLE_CLIENT_ID) return;
  try {
    await loadGsi();
    // nonce: o Google recebe o hash; o Supabase recebe o valor original e confere
    const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw)))].map(b => b.toString(16).padStart(2, '0')).join('');
    google.accounts.id.initialize({
      client_id: CFG.GOOGLE_CLIENT_ID, nonce: hash, ux_mode: 'popup', use_fedcm_for_button: true, context: 'signin',
      callback: async resp => {
        const { error } = await sb.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: raw });
        if (error) toast(errMsg(error), 'bad');   // deu certo: onAuthStateChange leva para a página certa
      }
    });
    if (!box.isConnected) return;
    google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', locale: 'pt-BR', width: Math.min(400, Math.max(220, box.clientWidth || 320)) });
  } catch (_) {
    if (fb) fb.hidden = false;
  }
}

const GOOGLE_G = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
function vLogin(mode) {
  const tabs = [['entrar', 'Entrar'], ['criar-conta', 'Criar conta'], ['esqueci', 'Esqueci a senha']];
  const body = {
    'entrar': `<form data-form="login" class="panel" style="padding:0;border:0">
        <div class="field"><label for="l-email">E-mail</label><input id="l-email" name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="l-pass">Senha</label><input id="l-pass" name="password" type="password" required autocomplete="current-password"></div>
        <button class="btn primary" type="submit">Entrar</button></form>`,
    'criar-conta': `<form data-form="signup" class="panel" style="padding:0;border:0">
        <div class="field"><label for="s-name">Nome completo</label><input id="s-name" name="name" required autocomplete="name"></div>
        <div class="field"><label for="s-email">E-mail</label><input id="s-email" name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="s-pass">Senha (mínimo 8 caracteres)</label><input id="s-pass" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        <button class="btn primary" type="submit">Criar conta</button>
        <p class="note">Organiza eventos com a gente? Use o mesmo e-mail que a administração cadastrou. Depois de confirmar o e-mail, seus eventos aparecem em “Meus eventos”.</p></form>`,
    'esqueci': `<form data-form="reset" class="panel" style="padding:0;border:0">
        <div class="field"><label for="r-email">E-mail da conta</label><input id="r-email" name="email" type="email" required autocomplete="email"></div>
        <button class="btn primary" type="submit">Enviar link para nova senha</button>
        <p class="note">Abra o link no mesmo navegador em que você pediu.</p></form>`
  }[mode] || '';
  const google = mode === 'esqueci' ? '' : `
    <div id="gsi-btn" class="gsi-btn" aria-live="polite"></div>
    <button class="btn google" type="button" data-act="google" id="google-fallback" ${CFG.GOOGLE_CLIENT_ID ? 'hidden' : ''}>${GOOGLE_G} Continuar com o Google</button>
    <div class="or"><span>ou com e-mail e senha</span></div>`;
  mount(`<div class="panel narrow">
    <div><div class="eyebrow">Sua conta</div><h1 style="font-size:1.8rem">Acesse a Catraca</h1>
    <p class="note">A mesma conta serve para comprar ingressos e, se você organiza eventos, para gerenciá-los.</p></div>
    <nav class="subtabs">${tabs.map(([k, t]) => `<a href="#/entrar/${k}" ${k === mode ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    <div id="auth-msg"></div>
    ${google}
    ${body}
    <p class="note">Ao entrar ou criar uma conta, você concorda com os <a href="termos.html" target="_blank">Termos de uso</a> e a <a href="privacidade.html" target="_blank">Política de privacidade</a>.</p>
  </div>`, {
    google: async b => {
      b.disabled = true;
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: BASE_URL } });
      if (error) { b.disabled = false; toast(errMsg(error), 'bad'); }
    }
  }, {
    login: async fd => {
      const { error } = await sb.auth.signInWithPassword({ email: fd.get('email'), password: fd.get('password') });
      if (error) throw error;
      // onAuthStateChange cuida do redirecionamento
    },
    signup: async fd => {
      const { data, error } = await sb.auth.signUp({ email: fd.get('email'), password: fd.get('password'), options: { data: { full_name: String(fd.get('name')).trim() }, emailRedirectTo: BASE_URL } });
      if (error) throw error;
      if (!data.session) document.getElementById('auth-msg').innerHTML = `<div class="msg ok">Conta criada. Enviamos um link de confirmação para ${esc(fd.get('email'))}. Abra o e-mail e clique no link para entrar.</div>`;
    },
    reset: async fd => {
      const { error } = await sb.auth.resetPasswordForEmail(fd.get('email'), { redirectTo: BASE_URL + '?recovery=1' });
      if (error) throw error;
      document.getElementById('auth-msg').innerHTML = `<div class="msg ok">Se existir uma conta com este e-mail, você vai receber um link para criar uma nova senha.</div>`;
    }
  });
  if (mode !== 'esqueci') googleButton();
}

/* ================= perfil ================= */
const fmtPhone = v => { const d = digits(v); return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.length === 10 ? d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3') : d; };
async function vProfile() {
  if (!requireLogin()) return;
  const u = me.user, p = me.profile || {};
  const providers = u.app_metadata?.providers || [u.app_metadata?.provider].filter(Boolean);
  const viaGoogle = providers.includes('google'), viaEmail = providers.includes('email');
  const roles = ['<span class="chip">Comprador</span>'];
  for (const o of me.organizers) roles.push(`<span class="chip accent">Organizador · ${esc(orgName(o))}</span>`);
  if (isStaff()) {
    roles.push(`<span class="chip">Portaria${me.staff.length ? ` · ${num(staffEventIds().length)} evento(s) liberado(s)` : ''}</span>`);
  }
  if (isAdmin()) roles.push('<span class="chip ok">Administração</span>');
  mount(`<div class="page-head"><div><div class="eyebrow">Minha conta</div><h1>Meu perfil</h1>
      <p>Seus dados aparecem nos pedidos e preenchem o primeiro ingresso quando o evento pede identificação.</p></div></div>
    <div class="grid2">
      <form class="panel" data-form="me">
        <h2>Dados</h2>
        <div class="field"><label for="p-name">Nome completo</label><input id="p-name" name="full_name" required autocomplete="name" value="${esc(p.full_name || '')}"></div>
        <div class="field"><label for="p-email">E-mail</label><input id="p-email" value="${esc(u.email)}" disabled><span class="note">É o e-mail da sua conta e não pode ser trocado aqui.</span></div>
        <div class="field"><label for="p-phone">Celular (opcional)</label><input id="p-phone" name="phone" inputmode="tel" autocomplete="tel" placeholder="(41) 99999-9999" value="${esc(fmtPhone(p.phone || ''))}" data-input="phone"></div>
        <button class="btn primary" type="submit">Salvar dados</button>
      </form>
      <div class="panel">
        <h2>Acesso</h2>
        <p class="note">Você entra com ${viaGoogle && viaEmail ? 'Google ou e-mail e senha' : viaGoogle ? 'sua conta Google' : 'e-mail e senha'}.</p>
        <div><span class="label">Neste sistema você é</span><div class="roles" style="margin-top:6px">${roles.join('')}</div></div>
        ${viaEmail ? `<form data-form="pass" class="panel" style="padding:0;border:0">
          <div class="field"><label for="p-pass">Nova senha (mínimo 8 caracteres)</label><input id="p-pass" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
          <button class="btn" type="submit">Trocar senha</button></form>` : ''}
        <div class="row"><a class="btn" href="#/meus-ingressos">Meus ingressos</a><button class="btn danger" type="button" data-act="out">Sair da conta</button></div>
      </div>
    </div>`, {
    out: () => logout(),
    'input:phone': el => { el.value = fmtPhone(el.value.slice(0, 16)); }
  }, {
    me: async fd => {
      const full_name = String(fd.get('full_name')).trim().replace(/\s+/g, ' ');
      const phone = digits(fd.get('phone'));
      if (full_name.length < 3) return toast('Informe seu nome completo.', 'bad');
      if (phone && (phone.length < 10 || phone.length > 11)) return toast('Celular inválido: use DDD + número.', 'bad');
      must(await sb.from('profiles').update({ full_name, phone }).eq('id', u.id));
      me.profile = { ...p, full_name, phone }; renderNav(); toast('Dados salvos.');
    },
    pass: async (fd, f) => {
      const { error } = await sb.auth.updateUser({ password: fd.get('password') });
      if (error) throw error;
      f.reset(); toast('Senha trocada.');
    }
  });
}

function vNewPassword() {
  if (!me.user) return vMessage('Link expirado', 'Peça um novo link em “Esqueci a senha”.');
  mount(`<div class="panel narrow"><h2>Criar nova senha</h2>
    <form data-form="newpass" class="panel" style="padding:0;border:0">
      <div class="field"><label for="n-pass">Nova senha (mínimo 8 caracteres)</label><input id="n-pass" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label for="n-pass2">Repita a nova senha</label><input id="n-pass2" name="password2" type="password" minlength="8" required autocomplete="new-password"></div>
      <button class="btn primary" type="submit">Salvar senha</button></form></div>`, {}, {
    newpass: async fd => {
      if (fd.get('password') !== fd.get('password2')) return toast('As senhas não são iguais.', 'bad');
      const { error } = await sb.auth.updateUser({ password: fd.get('password') });
      if (error) throw error;
      toast('Senha atualizada.'); go(homeFor());
    }
  });
}

/* ================= painel do organizador ================= */
async function vPanel() {
  loading();
  const ids = me.organizers.map(o => o.id);
  if (!ids.length) {
    if (isAdmin()) return go('#/admin');
    return vMessage('Nenhum evento vinculado', 'Quando a administração vincular um evento ao seu e-mail, ele aparece aqui.');
  }
  const [evs, cfg] = await Promise.all([
    sb.from('events').select(EV_OWNER + ',organizer_id').in('organizer_id', ids).order('starts_at', { ascending: false }).then(must),
    getSettings()
  ]);
  const charge = fmtCharge({ platform_fee_type: cfg.default_platform_type, platform_pct: cfg.default_platform_pct, platform_fee_fixed: cfg.default_platform_fixed });
  mount(`<div class="page-head"><div><div class="eyebrow">${esc(me.organizers.map(orgName).join(' · '))}</div><h1>Meus eventos</h1>
      <p>Crie eventos, edite informações e lotes, e acompanhe vendas, despesas e entradas.</p></div>
      <div class="row"><a class="btn" href="#/painel/equipe">Equipe de portaria</a><a class="btn" href="#/painel/dados">Dados cadastrais e de recebimento</a></div></div>
    <details class="panel" ${evs.length ? '' : 'open'}><summary>+ Criar evento</summary>
      <form data-form="new" class="formgrid">
        <div class="field full"><label for="pn-name">Nome do evento</label><input id="pn-name" name="name" required></div>
        <div class="field"><label for="pn-date">Data e hora</label><input id="pn-date" name="starts_at" type="datetime-local" required></div>
        ${me.organizers.length > 1 ? `<div class="field"><label for="pn-org">Organizador</label><select id="pn-org" name="organizer_id">${me.organizers.map(o => `<option value="${esc(o.id)}">${esc(orgName(o))}</option>`).join('')}</select></div>` : `<input type="hidden" name="organizer_id" value="${esc(ids[0])}">`}
        <div class="field"><label for="pn-venue">Local</label><input id="pn-venue" name="venue"></div>
        <div class="field"><label for="pn-city">Cidade / UF</label><input id="pn-city" name="city"></div>
        ${instField(1, 'pn')}
        <p class="note full">Cobranças definidas pela plataforma: taxa de serviço de ${num(cfg.default_fee_pct)}% paga pelo comprador e ${esc(charge)}.</p>
        <div class="full row"><button class="btn primary" type="submit">Criar e configurar lotes</button><span class="note">O evento nasce como rascunho. Publique depois de cadastrar os lotes.</span></div>
      </form>
    </details>
    ${evs.length ? `<div class="grid">${evs.map(ev => ticketCard(ev, `#/painel/evento/${ev.id}/info`)).join('')}</div>`
      : '<div class="empty"><h2>Nenhum evento ainda</h2><p>Crie o primeiro evento acima.</p></div>'}`, {}, {
    new: async fd => {
      const starts = fromLocalInput(fd.get('starts_at'));
      if (!starts) return toast('Informe a data e a hora.', 'bad');
      const ev = must(await sb.from('events').insert({ name: String(fd.get('name')).trim(), starts_at: starts, organizer_id: fd.get('organizer_id'), venue: String(fd.get('venue')).trim(), city: String(fd.get('city')).trim(), max_installments: readInst(fd) }).select('id').single());
      toast('Evento criado. Agora cadastre os lotes.'); go(`#/painel/evento/${ev.id}/lotes`);
    }
  });
}

async function vOrgData() {
  loading();
  const list = isAdmin() && !isOrganizer() ? [] : must(await sb.from('organizers').select('*').eq('user_id', me.user.id));
  if (!list.length) return vMessage('Sem cadastro de organizador', 'Sua conta não está vinculada a um organizador.');
  mount(`<div><a class="linkbtn" href="#/painel">← Meus eventos</a></div>
  <div class="page-head"><div><div class="eyebrow">Organizador</div><h1>Dados cadastrais e de recebimento</h1>
    <p>Nome, documento e e-mail são alterados pela administração. Contato e dados bancários você mesmo atualiza.</p></div></div>
  ${list.map(o => `<form class="panel medium" data-form="org" data-id="${esc(o.id)}">
    <div class="row between"><h2>${esc(o.legal_name)}</h2><span class="chip">${o.person_type === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física'}</span></div>
    <p class="note">${o.person_type === 'PJ' ? 'CNPJ' : 'CPF'} ${esc(fmtDoc(o.person_type, o.document))} · ${esc(o.email)}</p>
    ${orgEditableFields(o)}
    <div><button class="btn primary" type="submit">Salvar dados</button></div>
  </form>`).join('')}`, {}, {
    org: async (fd, f) => {
      must(await sb.from('organizers').update(orgEditablePayload(fd)).eq('id', f.dataset.id));
      await loadMe((await sb.auth.getSession()).data.session);
      toast('Dados salvos.');
    }
  });
}

function orgEditableFields(o = {}) {
  const pj = o.person_type === 'PJ';
  return `<div class="formgrid">
    <div class="field"><label for="o-trade-${esc(o.id || 'n')}" data-trade-label>${pj ? 'Nome fantasia' : 'Nome artístico / como aparece'}</label><input id="o-trade-${esc(o.id || 'n')}" name="trade_name" value="${esc(o.trade_name || '')}"></div>
    <div class="field"><label for="o-phone-${esc(o.id || 'n')}">Telefone / WhatsApp</label><input id="o-phone-${esc(o.id || 'n')}" name="phone" inputmode="tel" value="${esc(o.phone || '')}"></div>
    <div class="field full"><label for="o-pix-${esc(o.id || 'n')}">Chave PIX para repasse</label><input id="o-pix-${esc(o.id || 'n')}" name="pix_key" value="${esc(o.pix_key || '')}"></div>
    <div class="field"><label for="o-bank-${esc(o.id || 'n')}">Banco</label><input id="o-bank-${esc(o.id || 'n')}" name="bank_name" value="${esc(o.bank_name || '')}"></div>
    <div class="formgrid" style="gap:12px">
      <div class="field"><label for="o-ag-${esc(o.id || 'n')}">Agência</label><input id="o-ag-${esc(o.id || 'n')}" name="bank_agency" inputmode="numeric" value="${esc(o.bank_agency || '')}"></div>
      <div class="field"><label for="o-acc-${esc(o.id || 'n')}">Conta</label><input id="o-acc-${esc(o.id || 'n')}" name="bank_account" value="${esc(o.bank_account || '')}"></div>
    </div>
    <div class="field full"><label for="o-wallet-${esc(o.id || 'n')}">Recebimento online: Wallet ID da conta Asaas</label><input id="o-wallet-${esc(o.id || 'n')}" name="payout_account" class="mono" autocomplete="off" placeholder="ex.: 0b3a1c2d-…" value="${esc(o.payout_account || '')}">
      <span class="note">É para onde vai a sua parte das vendas online, automaticamente. Fica no Asaas, em Integrações → Wallet ID. Sem ele, os eventos não vendem online.</span></div>
  </div>`;
}
const orgEditablePayload = fd => ({ ...Object.fromEntries(['trade_name', 'phone', 'pix_key', 'bank_name', 'bank_agency', 'bank_account', 'payout_account'].map(k => [k, String(fd.get(k) || '').trim()])), payout_provider: 'asaas' });

/* ================= gestão de um evento (organizador e admin) ================= */
const MANAGE_TABS = [['info', 'Informações'], ['lotes', 'Lotes'], ['cupons', 'Cupons'], ['financeiro', 'Financeiro'], ['pedidos', 'Pedidos'], ['entrada', 'Entrada']];

async function vManage(id, tab) {
  loading();
  const ev = must(await sb.from('events').select('*, organizers(id,legal_name,trade_name,person_type,document,email,pix_key,bank_name,bank_agency,bank_account), ticket_types(*)').eq('id', id).maybeSingle());
  if (!ev) return vMessage('Evento não encontrado', 'Ele não existe ou não está vinculado à sua conta.');
  if (!managesEvent(ev)) return go(staffEventIds().includes(ev.id) ? '#/portaria/' + ev.id : '#/');
  const admin = isAdmin();
  // Evento gratuito (liberado pela administração ou só com lotes grátis): não tem cupom de desconto
  const noCoupons = !!ev.free_only || !(ev.ticket_types || []).some(t => Number(t.price) > 0);
  if (tab === 'cupons' && noCoupons) tab = 'info';
  const back = admin ? '#/admin/eventos' : '#/painel';
  const header = `<div><a class="linkbtn" href="${back}">← ${admin ? 'Administração' : 'Meus eventos'}</a></div>
    <div class="page-head"><div><div class="chips">${ev.published ? '<span class="chip ok">Publicado</span>' : '<span class="chip">Rascunho</span>'}${ev.organizers ? `<span class="chip accent">${esc(orgName(ev.organizers))}</span>` : '<span class="chip bad">Sem organizador</span>'}</div>
      <h1 style="margin-top:8px">${esc(ev.name)}</h1><p>${esc(fmtLong(ev.starts_at))} · ${esc(ev.venue)}${ev.city ? ', ' + esc(ev.city) : ''}</p></div>
      <a class="btn" href="#/evento/${esc(ev.id)}">Ver página pública</a></div>
    <nav class="subtabs">${MANAGE_TABS.filter(([k]) => k !== 'cupons' || !noCoupons).map(([k, t]) => `<a href="#/painel/evento/${esc(ev.id)}/${k}" ${k === tab ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const reload = () => vManage(id, tab);
  if (tab === 'lotes') return mLotes(ev, header, reload);
  if (tab === 'cupons') return mCoupons(ev, header, reload);
  if (tab === 'financeiro') return mFinance(ev, header, reload);
  if (tab === 'pedidos') return mOrders(ev, header);
  if (tab === 'entrada') return mCheckin(ev, header);
  return mInfo(ev, header, reload, admin);
}

async function mInfo(ev, header, reload, admin) {
  const orgs = admin ? must(await sb.from('organizers').select('id,legal_name,trade_name,person_type').order('legal_name')) : [];
  let armed = false;
  mount(header + `<form class="panel medium" data-form="info">
    <div class="formgrid">
      <div class="field full"><label for="e-name">Nome do evento</label><input id="e-name" name="name" required value="${esc(ev.name)}"></div>
      <div class="field"><label for="e-date">Data e hora</label><input id="e-date" name="starts_at" type="datetime-local" required value="${esc(toLocalInput(ev.starts_at))}"></div>
      ${admin ? `<div class="field"><label for="e-fee">Taxa de serviço cobrada do comprador (%)</label><input id="e-fee" name="fee_pct" type="number" min="0" max="30" step="0.5" value="${esc(ev.fee_pct)}"></div>` : ''}
      <div class="field"><label for="e-venue">Local</label><input id="e-venue" name="venue" value="${esc(ev.venue)}"></div>
      <div class="field"><label for="e-city">Cidade / UF</label><input id="e-city" name="city" value="${esc(ev.city)}"></div>
      ${instField(ev.max_installments, 'e')}
      <div class="field full"><label for="e-desc">Descrição</label><textarea id="e-desc" name="description" rows="5">${esc(ev.description)}</textarea></div>
      ${buyerFields(ev)}
      ${admin ? `
      <div class="field"><label for="e-org">Organizador responsável</label><select id="e-org" name="organizer_id"><option value="">Sem organizador</option>${orgs.map(o => `<option value="${esc(o.id)}" ${o.id === ev.organizer_id ? 'selected' : ''}>${esc(orgName(o))} (${o.person_type})</option>`).join('')}</select></div>
      ${chargeFields({ type: ev.platform_fee_type, pct: ev.platform_pct, fixed: ev.platform_fee_fixed }, 'e')}
      <label class="check full"><input type="checkbox" name="free_only" ${ev.free_only ? 'checked' : ''}> <span><b>Evento gratuito (liberado pela administração)</b>: sem taxa de serviço e sem comissão. Só aceita lotes gratuitos.</span></label>`
      : ev.free_only ? `<p class="note full">Evento gratuito liberado pela administração: sem taxa de serviço e sem comissão. Todos os lotes são gratuitos.</p>`
      : `<p class="note full">Cobranças definidas pela plataforma: taxa de serviço de ${num(ev.fee_pct)}% paga pelo comprador e ${esc(fmtCharge(ev))}. Só a administração altera.</p>`}
      <label class="check full"><input type="checkbox" name="published" ${ev.published ? 'checked' : ''}> Publicado: aparece na vitrine e aceita compras</label>
    </div>
    <div class="row between"><button class="btn primary" type="submit">Salvar informações</button>
      <button class="btn danger" type="button" data-act="del">Excluir evento</button></div>
  </form>`, {
    'change:ptype-fee': chargeToggle,
    del: async b => {
      if (!armed) { armed = true; b.classList.add('armed'); b.textContent = 'Clique de novo para excluir'; return; }
      const { error } = await sb.from('events').delete().eq('id', ev.id);
      if (error) return toast(/foreign key/i.test(error.message) ? 'Este evento já tem ingressos vendidos e não pode ser excluído. Despublique para encerrar as vendas.' : errMsg(error), 'bad');
      toast('Evento excluído.'); go(admin ? '#/admin/eventos' : '#/painel');
    }
  }, {
    info: async fd => {
      const starts = fromLocalInput(fd.get('starts_at'));
      if (!starts) return toast('Informe a data e a hora.', 'bad');
      const body = { name: String(fd.get('name')).trim(), starts_at: starts, venue: String(fd.get('venue')).trim(), city: String(fd.get('city')).trim(), description: String(fd.get('description')).trim(), published: fd.get('published') === 'on', max_installments: readInst(fd), ...readBuyerFields(fd) };
      if (admin) Object.assign(body, { organizer_id: fd.get('organizer_id') || null, fee_pct: Number(fd.get('fee_pct')) || 0, free_only: fd.get('free_only') === 'on' }, readCharge(fd));
      if (body.published && !(ev.ticket_types || []).length) toast('Lembre de cadastrar os lotes na aba “Lotes”.');
      must(await sb.from('events').update(body).eq('id', ev.id));
      toast('Informações salvas.'); reload();
    }
  });
}

async function mLotes(ev, header, reload) {
  const types = sortTypes(ev.ticket_types);
  const guestLots = types.filter(t => t.hidden);
  // Convites já emitidos ou pegos pelo link, por lote de convidados
  const guestTickets = guestLots.length ? must(await sb.from('tickets').select('code,checked_in_at,ticket_type_id,orders!inner(id,buyer_name,buyer_email,status,issued_by,guest_token,created_at)')
    .in('ticket_type_id', guestLots.map(t => t.id)).eq('orders.status', 'confirmed')) : [];
  const guestOrders = lot => {
    const m = new Map();
    for (const k of guestTickets.filter(k => k.ticket_type_id === lot.id)) {
      const o = m.get(k.orders.id) || { ...k.orders, n: 0, used: 0 }; o.n++; if (k.checked_in_at) o.used++; m.set(k.orders.id, o);
    }
    return [...m.values()].sort((a, b) => b.created_at.localeCompare(a.created_at));
  };
  const inviteUrl = c => `${BASE_URL}#/convite/${c}`;
  const guestPanel = t => { const list = guestOrders(t); return `<div class="panel" style="background:var(--surface-2)">
    <div class="row between"><h3 style="margin:0">Convidados · ${esc(t.name)}</h3><span class="chip">${num(t.sold)} de ${num(t.capacity)} convites usados</span></div>
    <form class="row" data-form="guest" data-id="${esc(t.id)}" style="flex-wrap:wrap;align-items:flex-end">
      <div class="field" style="flex:1;min-width:180px"><label for="gn-${esc(t.id)}">Nome do convidado</label><input id="gn-${esc(t.id)}" name="name" required></div>
      <div class="field" style="flex:1;min-width:200px"><label for="ge-${esc(t.id)}">E-mail (o ingresso vai para ele)</label><input id="ge-${esc(t.id)}" name="email" type="email" required></div>
      <div class="field" style="width:90px"><label for="gq-${esc(t.id)}">Ingressos</label><input id="gq-${esc(t.id)}" name="qty" type="number" min="1" max="10" value="1"></div>
      <button class="btn primary small" type="submit">Emitir convite</button>
    </form>
    <div class="field"><span class="label">Link de convite</span>
      ${t.invite_code ? `<div class="row"><input class="input mono" readonly value="${esc(inviteUrl(t.invite_code))}" style="flex:1;min-width:0" data-act="sel"><button class="btn small" type="button" data-act="copy-invite" data-url="${esc(inviteUrl(t.invite_code))}">Copiar</button><button class="btn small" type="button" data-act="invite-new" data-id="${esc(t.id)}">Trocar link</button><button class="btn small danger" type="button" data-act="invite-off" data-id="${esc(t.id)}">Desativar</button></div>
        <span class="note">Quem tem o link pega um convite por conta, até acabar a quantidade do lote. Trocar o link invalida o anterior.</span>`
      : `<div class="row"><button class="btn small" type="button" data-act="invite-on" data-id="${esc(t.id)}">Criar link de convite</button><span class="note">Para mandar a um grupo (imprensa, parceiros) em vez de emitir um por um.</span></div>`}</div>
    ${list.length ? `<div class="tablewrap"><table><thead><tr><th>Convidado</th><th>E-mail</th><th>Origem</th><th class="num">Ingressos</th><th>Entrada</th><th></th></tr></thead><tbody>
      ${list.map(o => `<tr><td>${esc(o.buyer_name)}</td><td>${esc(o.buyer_email)}</td><td>${o.issued_by ? 'Emitido' : 'Link'}</td><td class="num">${num(o.n)}</td>
        <td>${o.used ? `<span class="chip ok">${num(o.used)} entrou</span>` : '<span class="chip">Ainda não</span>'}</td>
        <td class="num">${o.used ? '' : `<button class="btn small danger" type="button" data-act="guest-cancel" data-id="${esc(o.id)}">Cancelar</button>`}</td></tr>`).join('')}
    </tbody></table></div>` : '<p class="note">Nenhum convite ainda.</p>'}
  </div>`; };
  const stLabel = { on: 'à venda', soon: 'ainda não começou', ended: 'período encerrado', soldout: 'esgotado' };
  // Segunda linha do lote: período de vendas e se o comprador vê a quantidade
  const extra = (t, p) => `<div class="typerow lotextra">
    <div class="field"><label for="${p}-start">Início das vendas (opcional)</label><input id="${p}-start" name="sales_start" type="datetime-local" value="${esc(toLocalInput(t?.sales_start))}"></div>
    <div class="field"><label for="${p}-end">Fim das vendas (opcional)</label><input id="${p}-end" name="sales_end" type="datetime-local" value="${esc(toLocalInput(t?.sales_end))}"></div>
    <label class="check" style="padding-bottom:9px"><input type="checkbox" name="show_remaining" ${t?.show_remaining ? 'checked' : ''}> Mostrar ao comprador quantos ingressos restam</label>
  </div>`;
  const free = !!ev.free_only;
  const priceField = (id, v) => free
    ? `<div class="field"><span class="label">Preço</span><input type="hidden" name="price" value="0"><div class="input" style="background:var(--surface-2)">Grátis</div></div>`
    : `<div class="field"><label for="${id}">Preço inteira (R$)</label><input id="${id}" name="price" type="number" min="0" step="0.01" required value="${esc(v ?? '')}"></div>`;
  const halfField = (on) => free ? '<span></span>' : `<label class="check" style="padding-bottom:9px"><input type="checkbox" name="allows_half" ${on ? 'checked' : ''}> Meia</label>`;
  const row = (t, i) => `<form class="lotbox" data-form="type" data-id="${esc(t.id)}">
    <div class="typerow">
    <div class="field"><label for="t-name-${i}">Nome do lote / setor <span class="note">(${t.hidden ? 'convidados · não aparece na página' : stLabel[lotState(t)]})</span></label><input id="t-name-${i}" name="name" required value="${esc(t.name)}"></div>
    ${t.hidden ? `<div class="field"><span class="label">Preço</span><input type="hidden" name="price" value="0"><div class="input" style="background:var(--surface-2)">Cortesia</div></div>` : priceField('t-price-' + i, t.price)}
    <div class="field"><label for="t-cap-${i}">Quantidade (vendidos: ${num(t.sold)})</label><input id="t-cap-${i}" name="capacity" type="number" min="${t.sold}" step="1" required value="${esc(t.capacity)}"></div>
    ${t.hidden ? '<span></span>' : halfField(t.allows_half)}
    <div class="row" style="padding-bottom:2px"><button class="btn small" type="submit">Salvar</button>${t.sold ? '' : `<button class="btn small danger" type="button" data-act="del" data-id="${esc(t.id)}" aria-label="Excluir lote">Excluir</button>`}</div>
    </div>${extra(t, 't' + i)}
  </form>`;
  const read = fd => {
    const start = fromLocalInput(String(fd.get('sales_start') || '')), end = fromLocalInput(String(fd.get('sales_end') || ''));
    if (start && end && new Date(end) <= new Date(start)) throw new Error('O fim das vendas precisa ser depois do início.');
    const hidden = fd.get('hidden') === 'on';
    return { name: String(fd.get('name')).trim(), price: hidden ? 0 : Number(fd.get('price')) || 0, capacity: Math.max(0, Math.floor(Number(fd.get('capacity')) || 0)),
             allows_half: !hidden && fd.get('allows_half') === 'on', sales_start: start, sales_end: end, show_remaining: fd.get('show_remaining') === 'on' };
  };
  mount(header + `<div class="panel">
    <div><h2>Lotes e setores</h2>${free ? '<div class="msg ok" style="margin:8px 0">Evento gratuito: todos os lotes são grátis. Defina só o nome, a quantidade de vagas e, se quiser, o período de inscrição.</div>' : ''}<p class="note">A meia-entrada custa metade da inteira e usa a mesma quantidade do lote. Cada lote para de vender no que vier primeiro: acabar a quantidade ou passar o fim do período. Por padrão, o comprador não vê quantos ingressos restam. Lotes com vendas não podem ser excluídos; diminua a quantidade até o total vendido para encerrar.</p></div>
    <div>${types.length ? types.map(row).join('') : '<p class="note">Nenhum lote ainda.</p>'}</div>
  </div>
  ${guestLots.map(guestPanel).join('')}
  <form class="panel" data-form="new"><h2>Novo lote</h2>
    <div class="typerow" style="border:0;padding:0">
      <div class="field"><label for="nt-name">Nome</label><input id="nt-name" name="name" required placeholder="Pista · 1º lote"></div>
      ${priceField('nt-price', '')}
      <div class="field"><label for="nt-cap">Quantidade</label><input id="nt-cap" name="capacity" type="number" min="1" step="1" required></div>
      ${halfField(true)}
      <div style="padding-bottom:2px"><button class="btn primary small" type="submit">Adicionar</button></div>
    </div>
    ${extra(null, 'nt')}
    <label class="check"><input type="checkbox" name="hidden" data-change="hidden-lot"> <span><b>Lote de convidados (cortesia)</b>: gratuito e fora da página do evento. Você emite os convites aqui ou libera um link secreto.</span></label>
  </form>`, {
    del: async b => {
      const { error } = await sb.from('ticket_types').delete().eq('id', b.dataset.id);
      if (error) return toast(errMsg(error), 'bad');
      toast('Lote excluído.'); reload();
    }
    , 'change:hidden-lot': el => { const f = el.closest('form'); const pr = f.querySelector('[name=price]'); if (pr && pr.type !== 'hidden') { pr.disabled = el.checked; if (el.checked) pr.value = 0; pr.required = !el.checked; } const h = f.querySelector('[name=allows_half]'); if (h) { h.disabled = el.checked; if (el.checked) h.checked = false; } },
    sel: el => el.select(),
    'copy-invite': async b => { try { await navigator.clipboard.writeText(b.dataset.url); toast('Link de convite copiado.'); } catch (_) { toast('Selecione o link e copie.', 'bad'); } },
    'invite-on': async b => { const { error } = await sb.rpc('set_invite_link', { p_type: b.dataset.id, p_on: true }); if (error) return toast(errMsg(error), 'bad'); reload(); },
    'invite-new': async b => { const { error } = await sb.rpc('set_invite_link', { p_type: b.dataset.id, p_on: true }); if (error) return toast(errMsg(error), 'bad'); toast('Link trocado. O anterior não funciona mais.'); reload(); },
    'invite-off': async b => { const { error } = await sb.rpc('set_invite_link', { p_type: b.dataset.id, p_on: false }); if (error) return toast(errMsg(error), 'bad'); toast('Link desativado.'); reload(); },
    'guest-cancel': async b => { const { error } = await sb.rpc('cancel_guest', { p_order: b.dataset.id }); if (error) return toast(errMsg(error), 'bad'); toast('Convite cancelado. A vaga voltou para o lote.'); reload(); }
  }, {
    type: async (fd, f) => {
      const body = read(fd); if (types.find(t => t.id === f.dataset.id)?.hidden) { body.price = 0; body.allows_half = false; }
      must(await sb.from('ticket_types').update(body).eq('id', f.dataset.id)); toast('Lote salvo.'); reload();
    },
    new: async fd => { must(await sb.from('ticket_types').insert({ ...read(fd), hidden: fd.get('hidden') === 'on', event_id: ev.id, sort: types.length })); toast('Lote adicionado.'); reload(); },
    guest: async (fd, f) => {
      const { error } = await sb.rpc('issue_guest', { p_type: f.dataset.id, p_name: String(fd.get('name') || '').trim(), p_email: String(fd.get('email') || '').trim(), p_qty: Math.max(1, Math.min(10, Number(fd.get('qty')) || 1)) });
      if (error) return toast(errMsg(error), 'bad');
      toast('Convite emitido. O ingresso chega no e-mail do convidado em instantes.'); reload();
    }
  });
}

async function mCoupons(ev, header, reload) {
  const [coupons, orders] = await Promise.all([
    sb.from('coupons').select('*').eq('event_id', ev.id).order('created_at', { ascending: false }).then(must),
    sb.from('orders').select('coupon_id,status,discount').eq('event_id', ev.id).not('coupon_id', 'is', null).then(must)
  ]);
  const types = sortTypes(ev.ticket_types);
  const typeName = id => types.find(t => t.id === id)?.name || 'lote removido';
  const uses = id => orders.filter(o => o.coupon_id === id && (o.status === 'confirmed' || o.status === 'pending')).length;
  const given = id => orders.filter(o => o.coupon_id === id && o.status === 'confirmed').reduce((a, o) => a + Number(o.discount), 0);
  const armed = new Set();
  const state = c => !c.active ? ['Desativado', ''] : c.valid_until && new Date(c.valid_until) < new Date() ? ['Expirado', 'bad'] : c.max_uses && uses(c.id) >= c.max_uses ? ['Esgotado', 'bad'] : ['Ativo', 'ok'];
  mount(header + `
  <form class="panel medium" data-form="new"><div><h2>Novo cupom</h2>
    <p class="note">O desconto sai da parte de quem organiza: a taxa de serviço e a cobrança da plataforma continuam calculadas sobre o preço cheio.</p></div>
    <div class="formgrid">
      <div class="field"><label for="cp-code">Código</label><input id="cp-code" name="code" required maxlength="30" autocomplete="off" autocapitalize="characters" placeholder="AMIGOS20" data-input="cpcode"></div>
      <div class="field"><label for="cp-type">Tipo de desconto</label><select id="cp-type" name="discount_type"><option value="percent">Percentual (%)</option><option value="fixed">Valor fixo por ingresso (R$)</option></select></div>
      <div class="field"><label for="cp-value">Desconto</label><input id="cp-value" name="discount_value" type="number" min="0.01" step="0.01" required placeholder="20"></div>
      <div class="field"><label for="cp-until">Válido até (opcional)</label><input id="cp-until" name="valid_until" type="datetime-local"></div>
      <div class="field"><label for="cp-max">Limite de usos (opcional)</label><input id="cp-max" name="max_uses" type="number" min="1" step="1" placeholder="Sem limite"></div>
      <div class="field" style="align-content:end"><label class="check"><input type="checkbox" name="once_per_buyer"> Cada pessoa usa só uma vez</label></div>
      <div class="field full"><span class="label">Vale para quais lotes (nenhum marcado = todos)</span>
        <div class="row" style="gap:6px 18px">${types.map(t => `<label class="check"><input type="checkbox" name="types" value="${esc(t.id)}"> ${esc(t.name)}</label>`).join('') || '<span class="note">Cadastre os lotes primeiro.</span>'}</div></div>
      <label class="check full"><input type="checkbox" name="include_half" checked> Vale também para meia-entrada</label>
    </div>
    <div><button class="btn primary" type="submit">Criar cupom</button></div>
  </form>
  <div class="panel"><h2>${num(coupons.length)} cupo${coupons.length === 1 ? 'm' : 'ns'}</h2>
    ${coupons.length ? `<div class="tablewrap"><table><thead><tr><th>Código</th><th>Desconto</th><th>Vale para</th><th class="num">Usos</th><th class="num">Descontado</th><th>Validade</th><th>Situação</th><th></th></tr></thead><tbody>
      ${coupons.map(c => { const [st, k] = state(c), u = uses(c.id); return `<tr>
        <td class="mono"><b>${esc(c.code.toUpperCase())}</b></td>
        <td>${c.discount_type === 'percent' ? num(c.discount_value) + '%' : money(c.discount_value) + ' / ingresso'}</td>
        <td>${esc(c.ticket_type_ids ? c.ticket_type_ids.map(typeName).join(', ') : 'Todos os lotes')}<div class="note">${c.include_half ? 'inclui meia' : 'sem meia'}${c.once_per_buyer ? ' · 1 por pessoa' : ''}</div></td>
        <td class="num">${num(u)}${c.max_uses ? ' / ' + num(c.max_uses) : ''}</td>
        <td class="num">${money(given(c.id))}</td>
        <td>${c.valid_until ? esc(fmtShort(c.valid_until)) : '<span class="note">sem prazo</span>'}</td>
        <td><span class="chip ${k}">${st}</span></td>
        <td class="num" style="white-space:nowrap"><button class="btn small" data-act="toggle" data-id="${esc(c.id)}" data-on="${c.active ? '1' : ''}">${c.active ? 'Desativar' : 'Ativar'}</button>
          ${u ? '' : `<button class="btn small danger" data-act="del" data-id="${esc(c.id)}">Excluir</button>`}</td></tr>`; }).join('')}
    </tbody></table></div><p class="note">Usos contam pedidos pagos e reservas em andamento. Cupom já usado não pode ser excluído; desative para encerrar.</p>`
    : '<p class="note">Nenhum cupom ainda.</p>'}
  </div>`, {
    'input:cpcode': el => { el.value = el.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''); },
    toggle: async b => { const { error } = await sb.from('coupons').update({ active: !b.dataset.on }).eq('id', b.dataset.id); if (error) return toast(errMsg(error), 'bad'); toast(b.dataset.on ? 'Cupom desativado.' : 'Cupom ativado.'); reload(); },
    del: async b => {
      if (!armed.has(b.dataset.id)) { armed.add(b.dataset.id); b.classList.add('armed'); b.textContent = 'Confirmar'; return; }
      const { error } = await sb.from('coupons').delete().eq('id', b.dataset.id);
      if (error) return toast(errMsg(error), 'bad'); toast('Cupom excluído.'); reload();
    }
  }, {
    new: async fd => {
      const type = fd.get('discount_type'), value = Number(fd.get('discount_value'));
      if (!(value > 0)) return toast('Informe o valor do desconto.', 'bad');
      if (type === 'percent' && value > 100) return toast('O percentual vai até 100%.', 'bad');
      const ids = fd.getAll('types');
      const body = { event_id: ev.id, code: String(fd.get('code')).trim().toUpperCase(), discount_type: type, discount_value: value,
        ticket_type_ids: ids.length ? ids : null, include_half: fd.get('include_half') === 'on', once_per_buyer: fd.get('once_per_buyer') === 'on',
        max_uses: fd.get('max_uses') ? Math.max(1, Math.round(Number(fd.get('max_uses')))) : null,
        valid_until: fd.get('valid_until') ? fromLocalInput(fd.get('valid_until')) : null };
      const { error } = await sb.from('coupons').insert(body);
      if (error) return toast(/coupons_event_code_key/.test(error.message) ? 'Já existe um cupom com este código neste evento.' : errMsg(error), 'bad');
      toast('Cupom criado.'); reload();
    }
  });
}

async function mFinance(ev, header, reload) {
  const [orders, tickets, expenses] = await Promise.all([
    sb.from('orders').select('id,subtotal,discount,fee,total,payment_method,payment_fee,commission,split_fee,organizer_amount,status').eq('event_id', ev.id).eq('status', 'confirmed').then(must),
    sb.from('tickets').select('order_id,ticket_type_id,kind,unit_price,discount,orders!inner(status)').eq('event_id', ev.id).eq('orders.status', 'confirmed').then(must),
    sb.from('expenses').select('*').eq('event_id', ev.id).order('due_date', { ascending: true, nullsFirst: false }).then(must)
  ]);
  const discounts = orders.reduce((a, o) => a + Number(o.discount || 0), 0);
  const sales = orders.reduce((a, o) => a + Number(o.subtotal), 0) - discounts;
  const fees = orders.reduce((a, o) => a + Number(o.fee), 0);
  // Pedidos online guardam a cobrança calculada na compra; pedidos antigos/manuais são calculados aqui
  const manualCommission = o => ev.platform_fee_type === 'fixed'
    ? tickets.filter(t => t.order_id === o.id).length * Number(ev.platform_fee_fixed)
    : Number(o.subtotal) * Number(ev.platform_pct) / 100;
  const online = orders.filter(o => o.payment_method === 'pix' || o.payment_method === 'card');
  const commission = Math.round(orders.reduce((a, o) => a + (o.payment_method === 'manual' ? manualCommission(o) : Number(o.commission)), 0) * 100) / 100;
  const splitFees = orders.reduce((a, o) => a + Number(o.split_fee), 0);
  const payFees = orders.reduce((a, o) => a + Number(o.payment_fee), 0);
  const autoPaid = online.reduce((a, o) => a + Number(o.organizer_amount), 0);
  const payout = sales - commission - splitFees;
  const expTotal = expenses.reduce((a, x) => a + Number(x.amount), 0);
  const expOpen = expenses.filter(x => !x.paid).reduce((a, x) => a + Number(x.amount), 0);
  const result = payout - expTotal;
  const byType = sortTypes(ev.ticket_types).map(t => {
    const ts = tickets.filter(x => x.ticket_type_id === t.id);
    return { t, full: ts.filter(x => x.kind === 'inteira').length, half: ts.filter(x => x.kind === 'meia').length, rev: ts.reduce((a, x) => a + Number(x.unit_price) - Number(x.discount || 0), 0) };
  });
  const org = ev.organizers;
  mount(header + `
  <div class="kpis">
    <div class="kpi"><div class="v">${money(sales)}</div><div class="l">vendas de ingressos (${num(tickets.length)} emitidos)${discounts ? `, já descontados ${money(discounts)} de cupons` : ''}</div></div>
    <div class="kpi"><div class="v">${money(commission)}</div><div class="l">cobrança da plataforma (${esc(fmtCharge(ev))})</div></div>
    <div class="kpi strong"><div class="v">${money(payout)}</div><div class="l">repasse ao organizador${splitFees ? ` (já descontados ${money(splitFees)} de taxa de split)` : ''}</div></div>
    <div class="kpi"><div class="v">${money(expTotal)}</div><div class="l">despesas lançadas (${money(expOpen)} a pagar)</div></div>
    <div class="kpi strong"><div class="v" style="color:${result < 0 ? 'var(--bad)' : 'var(--ok)'}">${money(result)}</div><div class="l">resultado (repasse − despesas)</div></div>
  </div>
  <p class="note">Taxas de serviço pagas pelos compradores: ${money(fees)}. Elas ficam com a plataforma e não entram no repasse.${payFees ? ` Taxas de Pix e cartão pagas pelos compradores: ${money(payFees)} (cobrem a tarifa do meio de pagamento).` : ''}</p>
  ${online.length ? `<div class="msg ok">${money(autoPaid)} de ${num(online.length)} pagamento${online.length > 1 ? 's' : ''} online já foram enviados automaticamente para a conta do organizador no meio de pagamento (split). Só pedidos pagos entram nestes números.</div>` : ''}
  <div class="two">
    <div class="panel"><h2>Vendas por lote</h2>
      <div class="tablewrap"><table><thead><tr><th>Lote</th><th class="num">Inteira</th><th class="num">Meia</th><th class="num">Ocupação</th><th class="num">Receita</th></tr></thead><tbody>
      ${byType.map(r => `<tr><td>${esc(r.t.name)}</td><td class="num">${num(r.full)}</td><td class="num">${num(r.half)}</td><td class="num">${num(r.t.sold)}/${num(r.t.capacity)}</td><td class="num">${money(r.rev)}</td></tr>`).join('') || '<tr><td colspan="5" class="note">Sem lotes.</td></tr>'}
      </tbody></table></div>
    </div>
    <div class="panel"><h2>Dados para repasse</h2>
      ${org ? `<p style="margin:0"><b>${esc(org.legal_name)}</b><br><span class="note">${org.person_type === 'PJ' ? 'CNPJ' : 'CPF'} ${esc(fmtDoc(org.person_type, org.document))}</span></p>
        <p style="margin:0">PIX: ${org.pix_key ? `<span class="mono">${esc(org.pix_key)}</span>` : '<span class="note">não informado</span>'}<br>
        Banco: ${esc([org.bank_name, org.bank_agency && 'ag. ' + org.bank_agency, org.bank_account && 'c/c ' + org.bank_account].filter(Boolean).join(' · ') || '—')}</p>
        ${isOrganizer() && me.organizers.some(o => o.id === org.id) ? '<a class="linkbtn" href="#/painel/dados">Atualizar dados de recebimento</a>' : ''}`
      : '<p class="note">Nenhum organizador vinculado a este evento.</p>'}
    </div>
  </div>
  <div class="panel"><h2>Despesas do evento</h2>
    ${expenses.length ? `<div class="tablewrap"><table><thead><tr><th>Descrição</th><th>Vencimento</th><th class="num">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
      ${expenses.map(x => `<tr><td>${esc(x.description)}</td><td>${esc(fmtDate(x.due_date))}</td><td class="num">${money(x.amount)}</td>
        <td><button class="btn small" data-act="toggle" data-id="${esc(x.id)}" data-paid="${x.paid ? '1' : ''}">${x.paid ? '✓ Pago' : 'A pagar'}</button></td>
        <td class="num"><button class="btn small danger" data-act="del" data-id="${esc(x.id)}">Excluir</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="note">Nenhuma despesa lançada. Registre cachês, som, aluguel do espaço, divulgação e o que mais tiver custo.</p>'}
    <form data-form="exp" class="formgrid" style="grid-template-columns:2fr 1fr 1fr auto;align-items:end">
      <div class="field"><label for="x-desc">Descrição</label><input id="x-desc" name="description" required placeholder="Aluguel do som"></div>
      <div class="field"><label for="x-amt">Valor (R$)</label><input id="x-amt" name="amount" type="number" min="0" step="0.01" required></div>
      <div class="field"><label for="x-due">Vencimento</label><input id="x-due" name="due_date" type="date"></div>
      <button class="btn primary" type="submit">Lançar</button>
    </form>
  </div>`, {
    toggle: async b => { const { error } = await sb.from('expenses').update({ paid: !b.dataset.paid }).eq('id', b.dataset.id); if (error) return toast(errMsg(error), 'bad'); reload(); },
    del: async b => { const { error } = await sb.from('expenses').delete().eq('id', b.dataset.id); if (error) return toast(errMsg(error), 'bad'); toast('Despesa excluída.'); reload(); }
  }, {
    exp: async fd => {
      must(await sb.from('expenses').insert({ event_id: ev.id, description: String(fd.get('description')).trim(), amount: Number(fd.get('amount')) || 0, due_date: fd.get('due_date') || null }));
      toast('Despesa lançada.'); reload();
    }
  });
}

async function mOrders(ev, header) {
  const orders = must(await sb.from('orders').select('id,code,status,payment_method,coupon_code,discount,buyer_name,buyer_email,subtotal,fee,total,created_at,tickets(code,type_name,kind,checked_in_at,holder_name,holder_cpf,holder_email,holder_phone)').eq('event_id', ev.id).order('created_at', { ascending: false }));
  const rows = q => orders.filter(o => !q || [o.code, o.buyer_name, o.buyer_email].some(v => String(v).toLowerCase().includes(q))).map(o => `<tr>
    <td class="mono">${esc(o.code)}</td><td>${esc(o.buyer_name)}${o.buyer_email ? `<div class="note">${esc(o.buyer_email)}</div>` : ''}</td>
    <td>${esc(Object.entries((o.tickets || []).reduce((m, t) => { const k = t.type_name + (t.kind === 'meia' ? ' (meia)' : ''); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => v + '× ' + k).join(', '))}</td>
    <td class="num">${num((o.tickets || []).filter(t => t.checked_in_at).length)}/${num((o.tickets || []).length)}</td>
    <td class="num">${money(o.total)}${o.coupon_code ? `<div class="note">cupom ${esc(o.coupon_code)} −${money(o.discount)}</div>` : ''}</td><td>${statusChip(o.status)}<div class="note">${esc({ pix: 'Pix', card: 'Cartão', manual: 'Combinado', free: 'Gratuito' }[o.payment_method] || '')}</div></td><td>${esc(fmtShort(o.created_at))}</td></tr>`).join('');
  mount(header + `<div class="panel">
    <div class="row between"><h2>${num(orders.length)} pedido${orders.length === 1 ? '' : 's'}</h2>
      <div class="row"><input class="input" style="width:240px;max-width:100%" placeholder="Buscar nome, e-mail ou pedido" data-input="q" aria-label="Buscar pedidos"><button class="btn small" data-act="csv" ${orders.length ? '' : 'disabled'}>Exportar planilha (CSV)</button></div></div>
    ${orders.length ? `<div class="tablewrap"><table><thead><tr><th>Pedido</th><th>Comprador</th><th>Ingressos</th><th class="num">Entradas</th><th class="num">Total</th><th>Situação</th><th>Data</th></tr></thead><tbody id="order-rows">${rows('')}</tbody></table></div>`
      : '<p class="note">Os pedidos aparecem aqui conforme o público compra.</p>'}
  </div>`, {
    'input:q': el => { document.getElementById('order-rows').innerHTML = rows(el.value.trim().toLowerCase()); },
    csv: () => {
      const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const lines = [['pedido', 'situacao', 'pagamento', 'cupom', 'ingresso', 'lote', 'tipo', 'comprador', 'email', 'data_compra', 'utilizado_em', 'titular_nome', 'titular_cpf', 'titular_email', 'titular_celular'].join(';')];
      for (const o of orders) for (const t of o.tickets || []) lines.push([o.code, (ORDER_STATUS[o.status] || [o.status])[0], o.payment_method, o.coupon_code || '', t.code, t.type_name, t.kind, o.buyer_name, o.buyer_email, fmtShort(o.created_at), t.checked_in_at ? fmtShort(t.checked_in_at) : '', t.holder_name, t.holder_cpf ? fmtDoc('PF', t.holder_cpf) : '', t.holder_email, t.holder_phone ? fmtPhone(t.holder_phone) : ''].map(q).join(';'));
      const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `pedidos-${ev.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`;
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  });
}

async function mCheckin(ev, header) {
  let stats = must(await sb.rpc('checkin_stats', { p_event: ev.id }));
  let stream = null, timer = null, busy = false, last = '', lastAt = 0, detector = null, jsqr = null;
  const show = html => { const el = document.getElementById('ci-result'); if (el) el.innerHTML = html; };
  const bad = (title, text) => `<div class="result bad"><strong>${esc(title)}</strong><span>${esc(text)}</span></div>`;
  const drawStats = () => {
    const el = document.getElementById('ci-stats'); if (!el) return;
    const recent = stats.recent || [];
    const mine = stats.scope === 'mine';
    el.innerHTML = (mine
      ? `<h2>Você liberou ${num(stats.mine)} ${stats.mine === 1 ? 'entrada' : 'entradas'}</h2>${stats.sectors ? `<p><span class="label">Você lê somente</span> ${stats.sectors.map(n => `<span class="chip accent">${esc(n)}</span>`).join(' ')}</p>` : ''}<p class="note">Suas últimas ${num(Math.min(10, recent.length) || 10)} leituras. As de outras pessoas da portaria não aparecem aqui.</p>`
      : `<h2>${num(stats.used)} de ${num(stats.total)} entradas</h2>
      <div class="bar"><i style="width:${stats.total ? Math.round(stats.used / stats.total * 100) : 0}%"></i></div>`) + `
      ${recent.length ? `<div class="tablewrap"><table><thead><tr><th>Código</th><th>Nome</th><th>Hora</th></tr></thead><tbody>
        ${recent.map(t => `<tr><td class="mono">${esc(t.code)}</td><td>${esc(t.buyer)}</td><td>${esc(fmtShort(t.at))}</td></tr>`).join('')}</tbody></table></div>`
      : `<p class="note">${mine ? 'Você ainda não registrou nenhuma entrada.' : 'Ninguém entrou ainda.'}</p>`}`;
  };
  const refreshStats = async () => { const { data } = await sb.rpc('checkin_stats', { p_event: ev.id }); if (data) { stats = data; drawStats(); } };

  // Resultado em tela cheia: verde (liberada), amarelo (meia: conferir documento), vermelho (não entra)
  let autoNext = null, lastOk = null;
  const overlay = () => document.getElementById('door-overlay') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'door-overlay' });
  const next = () => {
    clearTimeout(autoNext); autoNext = null; lastOk = null;
    const o = document.getElementById('door-overlay'); if (o) { o.className = ''; o.innerHTML = ''; }
    busy = false; last = ''; show(stream ? '<div class="result wait"><strong>Aponte para o próximo QR Code</strong></div>' : '');
    document.getElementById('code')?.focus({ preventScroll: true });
  };
  const screen = (kind, icon, title, lines, buttons) => {
    const o = overlay(); o.className = 'door-' + kind;
    o.innerHTML = `<div class="door-box" role="alert"><div class="door-icon" aria-hidden="true">${icon}</div><h2>${esc(title)}</h2>${lines}<div class="door-actions">${buttons}</div></div>`;
  };
  const nextBtn = (label = 'Próxima leitura', cls = '') => `<button class="door-btn ${cls}" type="button" data-door="next">${esc(label)}</button>`;
  const who = d => `<p class="door-who">${esc(d.buyer || '')}</p>${d.identified ? '<p class="door-sub"><b>Ingresso identificado:</b> confira o nome com um documento com foto</p>' : ''}<p class="door-sub">${esc(d.type || '')} · <span class="mono">${esc(d.code || '')}</span></p>`;
  const MEIA_DOCS = `<ul class="door-docs">
    <li><b>Estudante:</b> carteira estudantil (CIE) válida</li>
    <li><b>60 anos ou mais:</b> documento oficial com foto</li>
    <li><b>Pessoa com deficiência:</b> cartão do BPC ou documento do INSS (o acompanhante, quando necessário, também tem direito)</li>
    <li><b>Jovem de baixa renda (15 a 29 anos):</b> ID Jovem e documento com foto</li></ul>`;

  async function validate(raw) {
    const code = normCode(raw); if (!code) return;
    busy = true;
    show(`<div class="result wait"><strong>Validando ${esc(code)}…</strong></div>`);
    const { data, error } = await sb.rpc('check_in', { p_code: code, p_event: ev.id });
    show('');
    const st = error ? 'error' : data?.status;
    const ok = st === 'ok';
    try { navigator.vibrate?.(ok ? 120 : [90, 60, 90, 60, 90]); } catch (_) {}
    beep(ok);
    if (ok) {
      refreshStats(); lastOk = data;
      if (data.kind === 'meia') {
        return screen('meia', '!', 'Meia-entrada: confira o documento', who(data) + MEIA_DOCS,
          nextBtn('Documento conferido · próxima', 'go') + `<button class="door-btn ghost" type="button" data-door="undo">Sem documento: não liberar</button>`);
      }
      screen('ok', '✓', 'Entrada liberada', who(data) + '<div class="door-timer"><i></i></div>', nextBtn('Próxima leitura', 'go'));
      autoNext = setTimeout(next, 2800);   // inteira: volta sozinho para a câmera
      return;
    }
    if (st === 'used') return screen('bad', '✕', 'Ingresso já utilizado', `<p class="door-who">Entrou em ${esc(fmtShort(data.at))}</p><p class="door-sub">${esc(data.buyer || '')} · <span class="mono">${esc(data.code)}</span></p>`, nextBtn());
    if (st === 'other_sector') return screen('bad', '✕', 'Outro setor', `<p class="door-who">Ingresso de: ${esc(data.sector || '')}</p><p class="door-sub">Esta entrada não lê esse setor. Encaminhe a pessoa para a entrada certa.</p>`, nextBtn());
    if (st === 'other_event') return screen('bad', '✕', 'Não vale para este evento', '<p class="door-sub">Este ingresso não pertence a este evento. Oriente a pessoa a conferir o ingresso.</p>', nextBtn());
    if (st === 'not_paid') return screen('bad', '✕', 'Pagamento não confirmado', `<p class="door-sub">O pedido de <span class="mono">${esc(data.code)}</span> não está pago. A pessoa pode conferir em “Meus ingressos”.</p>`, nextBtn());
    if (st === 'error') return screen('bad', '✕', 'Não foi possível validar', `<p class="door-sub">${esc(errMsg(error))}</p>`, nextBtn('Tentar a próxima'));
    screen('bad', '✕', 'Código não encontrado', `<p class="door-sub">Confira os caracteres de <span class="mono">${esc(code)}</span>. Os códigos não usam 0, O, 1 nem I.</p>`, nextBtn());
  }
  // Botões da tela cheia (ficam fora do #app, por isso um ouvinte próprio)
  const onDoor = async e => {
    const b = e.target.closest('[data-door]'); if (!b) return;
    if (b.dataset.door === 'next') return next();
    if (b.dataset.door === 'undo' && lastOk) {
      b.disabled = true;
      const { data, error } = await sb.rpc('undo_check_in', { p_code: lastOk.code, p_event: ev.id });
      if (error) { b.disabled = false; return toast(errMsg(error), 'bad'); }
      refreshStats();
      screen('bad', '✕', 'Entrada não liberada', `<p class="door-sub">Sem documento, a meia-entrada não vale. O ingresso <span class="mono">${esc(lastOk.code)}</span> continua sem uso: a pessoa pode voltar com o documento ou acertar a diferença com a organização.</p>`, nextBtn());
      lastOk = null; return data;
    }
  };
  document.addEventListener('click', onDoor);

  function stopCam() {
    clearTimeout(timer); timer = null;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null;
    const sc = document.getElementById('scanner'); if (sc) sc.hidden = true;
    const b = document.getElementById('cam-btn'); if (b) b.textContent = 'Escanear QR Code';
  }
  async function startCam() {
    beep(true); // libera o som no navegador a partir deste toque
    if (!navigator.mediaDevices?.getUserMedia) return show(bad('Câmera indisponível', 'Este navegador não permite usar a câmera. Use Chrome ou Safari atualizados, ou digite o código.'));
    try {
      if (!detector && 'BarcodeDetector' in window) {
        try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (_) {}
      }
      if (!detector && !jsqr) { const g = await loadScript('assets/vendor/jsQR.js', 'jsQR'); jsqr = g.default || g; }
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    } catch (e) {
      const msg = e?.name === 'NotAllowedError' ? 'Permita o acesso à câmera no navegador (ícone de cadeado ao lado do endereço) e tente de novo.'
        : e?.name === 'NotFoundError' ? 'Nenhuma câmera encontrada neste aparelho.' : errMsg(e);
      return show(bad('Não foi possível abrir a câmera', msg));
    }
    const video = document.getElementById('cam');
    if (!video) return stopCam();
    video.srcObject = stream;
    await video.play().catch(() => {});
    document.getElementById('scanner').hidden = false;
    document.getElementById('cam-btn').textContent = 'Fechar câmera';
    show('<div class="result wait"><strong>Aponte para o QR Code do ingresso</strong></div>');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (!stream) return;
      if (!busy && video.readyState >= 2 && video.videoWidth) {
        let text = '';
        try {
          if (detector) text = (await detector.detect(video))[0]?.rawValue || '';
          else {
            const s = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.round(video.videoWidth * s); canvas.height = Math.round(video.videoHeight * s);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            text = jsqr(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data || '';
          }
        } catch (_) {}
        const code = text && normCode(text);
        if (code && !(code === last && Date.now() - lastAt < 4000)) {
          last = code; lastAt = Date.now();
          await validate(code);   // a câmera só volta a ler depois de "Próxima leitura" (ou sozinha, na inteira)
        }
      }
      timer = setTimeout(tick, 160);
    };
    tick();
  }

  mount(header + `<div class="two">
    <div class="panel"><h2>Validar ingresso</h2>
      <div class="scanner" id="scanner" hidden><video id="cam" playsinline muted></video><div class="aim" aria-hidden="true"></div></div>
      <button class="btn primary" type="button" data-act="cam" id="cam-btn">Escanear QR Code</button>
      <div id="ci-result"></div>
      <form data-form="check" class="row">
        <input id="code" name="code" class="input big-input" style="flex:1;min-width:0" placeholder="ABC234-1" autocomplete="off" autocapitalize="characters" aria-label="Código do ingresso" required>
        <button class="btn" type="submit">Validar código</button>
      </form>
      <p class="note">Sem câmera? Digite o código que aparece embaixo do QR. Cada ingresso só entra uma vez.</p>
    </div>
    <div class="panel" id="ci-stats"></div>
  </div>`, {
    cam: () => (stream ? stopCam() : startCam())
  }, {
    check: async (fd, f) => { await validate(fd.get('code')); f.reset(); }
  });
  drawStats();
  teardown = () => { stopCam(); clearTimeout(autoNext); document.removeEventListener('click', onDoor); document.getElementById('door-overlay')?.remove(); };
}

/* ================= portaria ================= */
// A portaria só acessa eventos de hoje em diante (Brasília), ou que começaram há menos de 12 horas.
// Mesma regra do banco (is_event_staff). Organizador e administração continuam vendo tudo.
const brDay = d => new Date(new Date(d).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
const doorOpen = ev => brDay(ev.starts_at) >= brDay(Date.now()) || new Date(ev.starts_at).getTime() > Date.now() - 12 * 3600e3;
async function vDoorList() {
  loading();
  const ids = staffEventIds();
  if (!isStaff()) return vMessage('Sem acesso à portaria', 'Sua conta não faz parte de nenhuma equipe de portaria.');
  const evs = ids.length ? must(await sb.from('events').select(EV_PUBLIC).in('id', ids).order('starts_at')).filter(doorOpen) : [];
  mount(`<div class="page-head"><div><div class="eyebrow">Equipe de portaria</div><h1>Portaria</h1>
      <p>Escolha o evento e leia os QR Codes dos ingressos na entrada.</p></div></div>
    ${evs.length ? `<div class="grid">${evs.map(ev => ticketCard(ev, '#/portaria/' + ev.id)).join('')}</div>`
      : '<div class="empty"><h2>Nenhum evento liberado</h2><p>Aqui aparecem os eventos de hoje e os próximos em que você está na portaria. Quem organiza o evento precisa liberar você para ele.</p></div>'}`);
}

async function vDoor(id) {
  loading();
  const ev = must(await sb.from('events').select('id,name,starts_at,venue,city,organizer_id').eq('id', id).maybeSingle());
  if (!ev || !(staffEventIds().includes(ev.id) || managesEvent(ev))) return vMessage('Evento não liberado', 'Você não está na portaria deste evento.');
  if (!managesEvent(ev) && !doorOpen(ev)) return vMessage('Evento encerrado', 'A portaria só tem acesso aos eventos de hoje e aos próximos.');
  const header = `<div><a class="linkbtn" href="#/portaria">← Portaria</a></div>
    <div class="page-head"><div><div class="chips"><span class="chip accent">Portaria</span></div>
      <h1 style="margin-top:8px">${esc(ev.name)}</h1><p>${esc(fmtLong(ev.starts_at))} · ${esc(ev.venue)}${ev.city ? ', ' + esc(ev.city) : ''}</p></div></div>`;
  return mCheckin(ev, header);
}

/* ================= equipe de portaria (organizador / admin) ================= */
async function vTeam(orgId) {
  loading();
  let org;
  if (isAdmin() && orgId) org = must(await sb.from('organizers').select('*').eq('id', orgId).maybeSingle());
  else org = me.organizers.find(o => !orgId || o.id === orgId);
  if (!org) return vMessage('Sem acesso', 'Só o organizador e a administração gerenciam a equipe de portaria.');
  const [evs, staff] = await Promise.all([
    sb.from('events').select('id,name,starts_at,ticket_types(id,name,hidden,sort)').eq('organizer_id', org.id).order('starts_at', { ascending: false }).then(must),
    sb.from('staff').select('id,name,email,user_id,staff_events(event_id,ticket_type_ids)').eq('organizer_id', org.id).order('name').then(must)
  ]);
  const armed = new Set();
  const back = isAdmin() && orgId ? `#/admin/organizador/${esc(org.id)}` : '#/painel';
  const others = me.organizers.filter(o => o.id !== org.id);
  mount(`<div><a class="linkbtn" href="${back}">← Voltar</a></div>
  <div class="page-head"><div><div class="eyebrow">${esc(orgName(org))}</div><h1>Equipe de portaria</h1>
    <p>Pessoas que só leem e validam ingressos nos eventos que você liberar. Elas não veem vendas, valores, e-mails de compradores nem alteram nada.</p></div>
    ${others.length && !(isAdmin() && orgId) ? `<div class="row">${others.map(o => `<a class="btn small" href="#/painel/equipe/${esc(o.id)}">${esc(orgName(o))}</a>`).join('')}</div>` : ''}</div>
  <form class="panel medium" data-form="add"><h2>Adicionar pessoa</h2>
    <div class="formgrid">
      <div class="field"><label for="st-name">Nome</label><input id="st-name" name="name" required autocomplete="off"></div>
      <div class="field"><label for="st-email">E-mail de acesso</label><input id="st-email" name="email" type="email" required autocomplete="off"></div>
    </div>
    <div class="row"><button class="btn primary" type="submit">Adicionar à equipe</button>
      <span class="note">A pessoa cria a conta no site com este mesmo e-mail. Depois de confirmar, vê só a tela de portaria.</span></div>
  </form>
  <div class="panel"><h2>${num(staff.length)} pessoa${staff.length === 1 ? '' : 's'} na equipe</h2>
    ${staff.length ? staff.map(s => {
      const on = new Set((s.staff_events || []).map(x => x.event_id));
      const secs = Object.fromEntries((s.staff_events || []).map(x => [x.event_id, x.ticket_type_ids || null]));
      // Setores (lotes) que a pessoa lê em cada evento liberado. Nenhum marcado = todos.
      const sectorBox = e => {
        const lots = sortTypes(e.ticket_types || []); if (lots.length < 2) return '';
        const sel = secs[e.id];
        return `<div class="sectors"><span class="label">Setores que ${esc(s.name.split(' ')[0])} lê em ${esc(e.name)}</span><div class="row" style="gap:4px 14px">
          <label class="check"><input type="checkbox" data-change="sec-all" data-staff="${esc(s.id)}" data-event="${esc(e.id)}" ${sel ? '' : 'checked'}> Todos</label>
          ${lots.map(t => `<label class="check"><input type="checkbox" data-change="sec" data-staff="${esc(s.id)}" data-event="${esc(e.id)}" value="${esc(t.id)}" ${sel && sel.includes(t.id) ? 'checked' : ''}> ${esc(t.name)}${t.hidden ? ' <span class="note">(convidados)</span>' : ''}</label>`).join('')}</div></div>`;
      };
      return `<div class="evrow" style="display:grid;gap:10px;padding:14px 0;border-top:1px solid var(--line)">
        <div class="row between"><div><b>${esc(s.name)}</b> ${s.user_id ? '<span class="chip ok">Conta ativa</span>' : '<span class="chip">Aguardando cadastro</span>'}<div class="note">${esc(s.email)}</div></div>
          <button class="btn small danger" data-act="del" data-id="${esc(s.id)}">Remover da equipe</button></div>
        ${evs.length ? `<div class="row" style="gap:6px 18px">${evs.map(e => `<label class="check"><input type="checkbox" data-change="ev" data-staff="${esc(s.id)}" data-event="${esc(e.id)}" ${on.has(e.id) ? 'checked' : ''}> ${esc(e.name)} <span class="note">${esc(fmtShort(e.starts_at))}</span></label>`).join('')}</div>`
          : '<p class="note">Você ainda não tem eventos para liberar.</p>'}
        ${evs.filter(e => on.has(e.id)).map(sectorBox).join('')}
      </div>`;
    }).join('') : '<p class="note">Ninguém na equipe ainda.</p>'}
  </div>`, {
    'change:ev': async el => {
      el.disabled = true;
      const { error } = el.checked
        ? await sb.from('staff_events').insert({ staff_id: el.dataset.staff, event_id: el.dataset.event })
        : await sb.from('staff_events').delete().eq('staff_id', el.dataset.staff).eq('event_id', el.dataset.event);
      el.disabled = false;
      if (error) { el.checked = !el.checked; return toast(errMsg(error), 'bad'); }
      toast(el.checked ? 'Acesso liberado para este evento.' : 'Acesso removido deste evento.');
      vTeam(orgId);
    },
    'change:sec-all': async el => {
      if (!el.checked) { el.checked = true; return toast('Para limitar, marque os setores desejados.'); }
      const { error } = await sb.from('staff_events').update({ ticket_type_ids: null }).eq('staff_id', el.dataset.staff).eq('event_id', el.dataset.event);
      if (error) return toast(errMsg(error), 'bad');
      toast('Lê todos os setores deste evento.'); vTeam(orgId);
    },
    'change:sec': async el => {
      const box = el.closest('.sectors');
      const ids = [...box.querySelectorAll('input[data-change="sec"]:checked')].map(i => i.value);
      const all = box.querySelectorAll('input[data-change="sec"]').length;
      const { error } = await sb.from('staff_events').update({ ticket_type_ids: ids.length && ids.length < all ? ids : null }).eq('staff_id', el.dataset.staff).eq('event_id', el.dataset.event);
      if (error) { el.checked = !el.checked; return toast(errMsg(error), 'bad'); }
      box.querySelector('[data-change="sec-all"]').checked = !(ids.length && ids.length < all);
      toast(ids.length && ids.length < all ? 'Setores atualizados.' : 'Lê todos os setores deste evento.');
    },
    del: async b => {
      if (!armed.has(b.dataset.id)) { armed.add(b.dataset.id); b.classList.add('armed'); b.textContent = 'Clique de novo para remover'; return; }
      const { error } = await sb.from('staff').delete().eq('id', b.dataset.id);
      if (error) return toast(errMsg(error), 'bad');
      toast('Pessoa removida da equipe.'); vTeam(orgId);
    }
  }, {
    add: async fd => {
      const { data, error } = await sb.from('staff').insert({ organizer_id: org.id, name: String(fd.get('name')).trim(), email: String(fd.get('email')).trim().toLowerCase() }).select('user_id').single();
      if (error) throw (/staff_org_email_key/.test(error.message) ? new Error('Esta pessoa já está na equipe.') : error);
      toast(data.user_id ? 'Adicionada. Ela já tem conta: marque os eventos liberados.' : 'Adicionada. Ela terá acesso ao criar a conta com este e-mail.');
      vTeam(orgId);
    }
  });
}

/* ================= administração ================= */
async function vAdmin(tab) {
  loading();
  const head = `<div class="page-head"><div><div class="eyebrow">Administração geral</div><h1>Administração</h1>
    <p>Crie eventos, cadastre organizadores (pessoa física ou jurídica) e vincule cada evento a quem vai gerenciá-lo.</p></div></div>
    <nav class="subtabs"><a href="#/admin/eventos" ${tab === 'eventos' ? 'aria-current="page"' : ''}>Eventos</a><a href="#/admin/organizadores" ${tab === 'organizadores' ? 'aria-current="page"' : ''}>Organizadores</a><a href="#/admin/configuracoes" ${tab === 'configuracoes' ? 'aria-current="page"' : ''}>Configurações</a></nav>`;
  const cfg = await getSettings();
  if (tab === 'configuracoes') {
    return mount(head + `<form class="panel medium" data-form="cfg">
      <div><h2>Cobrança padrão da plataforma</h2><p class="note">Vale para os eventos que os organizadores criarem e vem preenchida quando você cria um evento. Eventos que já existem não mudam; ajuste cada um em Gerenciar → Informações. Só a administração altera esses valores.</p></div>
      <div class="formgrid">
        <div class="field full"><label for="c-fee">Taxa de serviço paga pelo comprador (%)</label><input id="c-fee" name="default_fee_pct" type="number" min="0" max="30" step="0.5" value="${esc(cfg.default_fee_pct)}"></div>
        ${chargeFields({ type: cfg.default_platform_type, pct: cfg.default_platform_pct, fixed: cfg.default_platform_fixed }, 'c')}
      </div>
      <div><h2>Pagamento online (Asaas)</h2><p class="note">As taxas abaixo são acrescentadas ao total do comprador conforme ele escolhe Pix ou cartão, para cobrir a tarifa do Asaas. Confira os valores do seu plano no Asaas. A taxa de split é descontada da parte do organizador.</p></div>
      <label class="check"><input type="checkbox" name="payments_enabled" ${cfg.payments_enabled ? 'checked' : ''}> Vender com pagamento online (Pix e cartão). Desligado: o pedido é confirmado na hora e o pagamento é combinado por fora.</label>
      <div class="formgrid">
        <div class="field"><label for="c-pixf">Pix: tarifa fixa (R$)</label><input id="c-pixf" name="pix_fee_fixed" type="number" min="0" step="0.01" value="${esc(cfg.pix_fee_fixed ?? 0)}"></div>
        <div class="field"><label for="c-pixp">Pix: tarifa percentual (%)</label><input id="c-pixp" name="pix_fee_pct" type="number" min="0" max="50" step="0.01" value="${esc(cfg.pix_fee_pct ?? 0)}"></div>
        <div class="field"><label for="c-cardf">Cartão: tarifa fixa (R$)</label><input id="c-cardf" name="card_fee_fixed" type="number" min="0" step="0.01" value="${esc(cfg.card_fee_fixed ?? 0)}"></div>
        <div class="field"><label for="c-cardp">Cartão à vista: tarifa percentual (%)</label><input id="c-cardp" name="card_fee_pct" type="number" min="0" max="50" step="0.01" value="${esc(cfg.card_fee_pct ?? 0)}"></div>
        <div class="field"><label for="c-card26">Cartão de 2 a 6 parcelas: tarifa percentual (%)</label><input id="c-card26" name="card_fee_pct_2_6" type="number" min="0" max="50" step="0.01" value="${esc(cfg.card_fee_pct_2_6 ?? 0)}"></div>
        <div class="field"><label for="c-card712">Cartão de 7 a 12 parcelas: tarifa percentual (%)</label><input id="c-card712" name="card_fee_pct_7_12" type="number" min="0" max="50" step="0.01" value="${esc(cfg.card_fee_pct_7_12 ?? 0)}"></div>
        <div class="field"><label for="c-split">Taxa de split por pedido (R$, paga pelo organizador)</label><input id="c-split" name="split_fee_fixed" type="number" min="0" step="0.01" value="${esc(cfg.split_fee_fixed ?? 0)}"></div>
        <div class="field"><label for="c-res">Tempo para pagar (minutos)</label><input id="c-res" name="reservation_minutes" type="number" min="5" max="120" step="1" value="${esc(cfg.reservation_minutes ?? 15)}"></div>
      </div>
      <div><button class="btn primary" type="submit">Salvar configurações</button></div>
    </form>`, { 'change:ptype-fee': chargeToggle }, {
      cfg: async fd => {
        const c = readCharge(fd);
        const n = k => Number(fd.get(k)) || 0;
        must(await sb.from('settings').update({ default_fee_pct: n('default_fee_pct'), default_platform_type: c.platform_fee_type, default_platform_pct: c.platform_pct, default_platform_fixed: c.platform_fee_fixed,
          payments_enabled: fd.get('payments_enabled') === 'on', pix_fee_fixed: n('pix_fee_fixed'), pix_fee_pct: n('pix_fee_pct'), card_fee_fixed: n('card_fee_fixed'), card_fee_pct: n('card_fee_pct'), card_fee_pct_2_6: n('card_fee_pct_2_6'), card_fee_pct_7_12: n('card_fee_pct_7_12'),
          split_fee_fixed: n('split_fee_fixed'), reservation_minutes: Math.min(120, Math.max(5, Math.round(n('reservation_minutes')) || 15)), updated_at: new Date().toISOString() }).eq('id', 1));
        toast('Configurações salvas.');
      }
    });
  }
  const orgs = must(await sb.from('organizers').select('*').order('legal_name'));
  if (tab === 'organizadores') {
    const counts = must(await sb.from('events').select('organizer_id')).reduce((m, e) => { if (e.organizer_id) m[e.organizer_id] = (m[e.organizer_id] || 0) + 1; return m; }, {});
    return mount(head + `<div class="panel"><div class="row between"><h2>${num(orgs.length)} organizador${orgs.length === 1 ? '' : 'es'}</h2><a class="btn primary" href="#/admin/organizador/novo">+ Novo organizador</a></div>
      ${orgs.length ? `<div class="tablewrap"><table><thead><tr><th>Nome / razão social</th><th>Tipo</th><th>Documento</th><th>E-mail</th><th>Conta</th><th>Recebimento online</th><th class="num">Eventos</th><th></th></tr></thead><tbody>
        ${orgs.map(o => `<tr><td><b>${esc(o.legal_name)}</b>${o.trade_name ? `<div class="note">${esc(o.trade_name)}</div>` : ''}</td><td>${o.person_type}</td><td class="mono">${esc(fmtDoc(o.person_type, o.document))}</td><td>${esc(o.email)}</td>
          <td>${o.user_id ? '<span class="chip ok">Ativa</span>' : '<span class="chip">Aguardando cadastro</span>'}</td>
          <td>${o.payout_account ? '<span class="chip ok">Carteira Asaas</span>' : `<span class="chip ${cfg.payments_enabled ? 'bad' : ''}">Sem carteira</span>`}</td><td class="num">${num(counts[o.id] || 0)}</td>
          <td class="num"><a class="btn small" href="#/admin/organizador/${esc(o.id)}">Abrir</a></td></tr>`).join('')}</tbody></table></div>`
        : '<p class="note">Cadastre o primeiro organizador para poder vincular eventos.</p>'}</div>`);
  }
  const evs = must(await sb.from('events').select('id,name,starts_at,published,organizer_id,free_only,platform_pct,platform_fee_type,platform_fee_fixed,ticket_types(capacity,sold)').order('starts_at', { ascending: false }));
  const totalSold = evs.reduce((a, e) => a + (e.ticket_types || []).reduce((b, t) => b + t.sold, 0), 0);
  const refunds = must(await sb.from('orders').select('id,code,buyer_name,buyer_email,total,paid_at,events(name)').eq('status', 'refund_needed').order('paid_at'));
  const refundPanel = refunds.length ? `<div class="panel" style="border-color:var(--bad)"><h2>${num(refunds.length)} pagamento${refunds.length > 1 ? 's' : ''} para devolver</h2>
    <p class="note">Estas pessoas pagaram depois de a reserva vencer e os ingressos já tinham esgotado. Faça o estorno no Asaas (Cobranças → a cobrança → Estornar) e marque aqui.</p>
    <div class="tablewrap"><table><thead><tr><th>Pedido</th><th>Comprador</th><th>Evento</th><th class="num">Valor</th><th></th></tr></thead><tbody>
    ${refunds.map(o => `<tr><td class="mono">${esc(o.code)}</td><td>${esc(o.buyer_name)}<div class="note">${esc(o.buyer_email)}</div></td><td>${esc(o.events?.name)}</td><td class="num">${money(o.total)}</td>
      <td class="num"><button class="btn small" data-act="refunded" data-id="${esc(o.id)}">Marcar como devolvido</button></td></tr>`).join('')}</tbody></table></div></div>` : '';
  const orgOptions = sel => `<option value="">Sem organizador</option>` + orgs.map(o => `<option value="${esc(o.id)}" ${o.id === sel ? 'selected' : ''}>${esc(orgName(o))} (${o.person_type})</option>`).join('');
  mount(head + `
  <div class="kpis">
    <div class="kpi"><div class="v">${num(evs.length)}</div><div class="l">eventos cadastrados</div></div>
    <div class="kpi"><div class="v">${num(evs.filter(e => e.published && !isPast(e)).length)}</div><div class="l">à venda agora</div></div>
    <div class="kpi"><div class="v">${num(totalSold)}</div><div class="l">ingressos emitidos</div></div>
    <div class="kpi"><div class="v">${num(evs.filter(e => !e.organizer_id).length)}</div><div class="l">eventos sem organizador</div></div>
  </div>
  ${refundPanel}
  <details class="panel" ${evs.length ? '' : 'open'}><summary>+ Criar evento</summary>
    <form data-form="new" class="formgrid">
      <div class="field full"><label for="n-name">Nome do evento</label><input id="n-name" name="name" required></div>
      <div class="field"><label for="n-date">Data e hora</label><input id="n-date" name="starts_at" type="datetime-local" required></div>
      <div class="field"><label for="n-org">Vincular ao organizador</label><select id="n-org" name="organizer_id">${orgOptions('')}</select></div>
      <div class="field"><label for="n-venue">Local</label><input id="n-venue" name="venue"></div>
      <div class="field"><label for="n-city">Cidade / UF</label><input id="n-city" name="city"></div>
      ${instField(1, 'n')}
      <div class="field"><label for="n-fee">Taxa de serviço paga pelo comprador (%)</label><input id="n-fee" name="fee_pct" type="number" min="0" max="30" step="0.5" value="${esc(cfg.default_fee_pct)}"></div>
      ${chargeFields({ type: cfg.default_platform_type, pct: cfg.default_platform_pct, fixed: cfg.default_platform_fixed }, 'n')}
      <label class="check full"><input type="checkbox" name="free_only" > <span><b>Evento gratuito (liberado pela administração)</b>: sem taxa de serviço e sem comissão. Só aceita lotes gratuitos.</span></label>
      <div class="full row"><button class="btn primary" type="submit">Criar e configurar lotes</button><span class="note">O evento nasce como rascunho. Publique depois de cadastrar os lotes.</span></div>
    </form>
  </details>
  <div class="panel"><h2>Eventos</h2>
    ${evs.length ? `<div class="tablewrap"><table><thead><tr><th>Evento</th><th>Data</th><th>Organizador</th><th>Cobrança</th><th>Situação</th><th class="num">Vendidos</th><th></th></tr></thead><tbody>
      ${evs.map(e => { const cap = (e.ticket_types || []).reduce((a, t) => a + t.capacity, 0), sold = (e.ticket_types || []).reduce((a, t) => a + t.sold, 0); return `<tr>
        <td><b>${esc(e.name)}</b></td><td>${esc(fmtShort(e.starts_at))}</td>
        <td><select class="input" style="min-width:180px" data-change="link" data-id="${esc(e.id)}" aria-label="Organizador de ${esc(e.name)}">${orgOptions(e.organizer_id)}</select></td>
        <td style="white-space:nowrap">${e.free_only ? '<span class="chip ok">Gratuito</span>' : e.platform_fee_type === 'fixed' ? `${money(e.platform_fee_fixed)}/ingr.` : `${num(e.platform_pct)}%`}</td>
        <td>${isPast(e) ? '<span class="chip">Encerrado</span>' : e.published ? '<span class="chip ok">Publicado</span>' : '<span class="chip">Rascunho</span>'}</td>
        <td class="num">${num(sold)}/${num(cap)}</td><td class="num"><a class="btn small" href="#/painel/evento/${esc(e.id)}/info">Gerenciar</a></td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="note">Nenhum evento ainda.</p>'}
  </div>`, {
    'change:ptype-fee': chargeToggle,
    refunded: async b => { const { error } = await sb.rpc('mark_refunded', { p_order: b.dataset.id }); if (error) return toast(errMsg(error), 'bad'); toast('Devolução registrada.'); vAdmin(tab); },
    'change:link': async el => {
      const { error } = await sb.from('events').update({ organizer_id: el.value || null }).eq('id', el.dataset.id);
      if (error) { toast(errMsg(error), 'bad'); return vAdmin(tab); }
      toast(el.value ? 'Evento vinculado ao organizador.' : 'Organizador removido do evento.');
    }
  }, {
    new: async fd => {
      const starts = fromLocalInput(fd.get('starts_at'));
      if (!starts) return toast('Informe a data e a hora.', 'bad');
      const ev = must(await sb.from('events').insert({ name: String(fd.get('name')).trim(), starts_at: starts, organizer_id: fd.get('organizer_id') || null, venue: String(fd.get('venue')).trim(), city: String(fd.get('city')).trim(), fee_pct: Number(fd.get('fee_pct')) || 0, max_installments: readInst(fd), ...readCharge(fd), free_only: fd.get('free_only') === 'on' }).select('id').single());
      toast('Evento criado. Agora cadastre os lotes.'); go(`#/painel/evento/${ev.id}/lotes`);
    }
  });
}

async function vAdminOrganizer(id) {
  loading();
  const isNew = id === 'novo';
  const o = isNew ? { person_type: 'PJ' } : must(await sb.from('organizers').select('*').eq('id', id).maybeSingle());
  if (!o) return vMessage('Organizador não encontrado', 'Ele pode ter sido excluído.');
  const evs = isNew ? [] : must(await sb.from('events').select('id,name,starts_at,organizer_id,published').order('starts_at', { ascending: false }));
  const mine = evs.filter(e => e.organizer_id === o.id), others = evs.filter(e => e.organizer_id !== o.id);
  let armed = false;
  const labels = t => t === 'PJ' ? ['Razão social', 'CNPJ', 'Nome fantasia'] : ['Nome completo', 'CPF', 'Nome artístico / como aparece'];
  const [l1, l2] = labels(o.person_type);
  mount(`<div><a class="linkbtn" href="#/admin/organizadores">← Organizadores</a></div>
  <div class="page-head"><div><div class="eyebrow">Organizador</div><h1>${isNew ? 'Novo organizador' : esc(o.legal_name)}</h1>
    ${isNew ? '<p>A pessoa recebe acesso quando criar a conta no site com este mesmo e-mail e confirmar.</p>'
      : `<p>${o.user_id ? '<span class="chip ok">Conta ativa</span>' : '<span class="chip">Aguardando a pessoa criar a conta com ' + esc(o.email) + '</span>'}</p>`}</div></div>
  <form class="panel medium" data-form="org">
    <div class="field"><span class="label">Tipo de pessoa</span>
      <div class="seg" role="radiogroup"><label><input type="radio" name="person_type" value="PJ" data-change="ptype" ${o.person_type === 'PJ' ? 'checked' : ''}>Pessoa jurídica</label><label><input type="radio" name="person_type" value="PF" data-change="ptype" ${o.person_type === 'PF' ? 'checked' : ''}>Pessoa física</label></div></div>
    <div class="formgrid">
      <div class="field full"><label for="a-legal" id="lbl-legal">${l1}</label><input id="a-legal" name="legal_name" required value="${esc(o.legal_name || '')}"></div>
      <div class="field"><label for="a-doc" id="lbl-doc">${l2}</label><input id="a-doc" name="document" required inputmode="numeric" value="${esc(fmtDoc(o.person_type, o.document || ''))}"></div>
      <div class="field"><label for="a-email">E-mail de acesso</label><input id="a-email" name="email" type="email" required value="${esc(o.email || '')}"></div>
    </div>
    ${orgEditableFields(o)}
    <div class="row between"><button class="btn primary" type="submit">${isNew ? 'Cadastrar organizador' : 'Salvar alterações'}</button>
      ${isNew ? '' : '<button class="btn danger" type="button" data-act="del">Excluir organizador</button>'}</div>
  </form>
  ${isNew ? '' : `<div class="row"><a class="btn" href="#/painel/equipe/${esc(o.id)}">Equipe de portaria deste organizador</a></div>`}
  ${isNew ? '' : `<div class="panel medium"><h2>Eventos vinculados</h2>
    ${mine.length ? `<div class="tablewrap"><table><tbody>${mine.map(e => `<tr><td><b>${esc(e.name)}</b><div class="note">${esc(fmtShort(e.starts_at))}</div></td><td>${e.published ? '<span class="chip ok">Publicado</span>' : '<span class="chip">Rascunho</span>'}</td>
      <td class="num"><a class="btn small" href="#/painel/evento/${esc(e.id)}/info">Gerenciar</a> <button class="btn small danger" data-act="unlink" data-id="${esc(e.id)}">Desvincular</button></td></tr>`).join('')}</tbody></table></div>`
      : '<p class="note">Nenhum evento vinculado.</p>'}
    ${others.length ? `<form data-form="link" class="row"><select name="event_id" class="input" style="flex:1;min-width:200px" aria-label="Evento para vincular">${others.map(e => `<option value="${esc(e.id)}">${esc(e.name)} · ${esc(fmtShort(e.starts_at))}${e.organizer_id ? ' (troca de organizador)' : ''}</option>`).join('')}</select><button class="btn primary" type="submit">Vincular evento</button></form>` : ''}
  </div>`}`, {
    'change:ptype': el => {
      const [a, b, c] = labels(el.value);
      document.getElementById('lbl-legal').textContent = a; document.getElementById('lbl-doc').textContent = b;
      const t = document.querySelector('[data-trade-label]'); if (t) t.textContent = c;
    },
    unlink: async b => { const { error } = await sb.from('events').update({ organizer_id: null }).eq('id', b.dataset.id); if (error) return toast(errMsg(error), 'bad'); toast('Evento desvinculado.'); vAdminOrganizer(id); },
    del: async b => {
      if (!armed) { armed = true; b.classList.add('armed'); b.textContent = 'Clique de novo para excluir'; return; }
      const { error } = await sb.from('organizers').delete().eq('id', o.id);
      if (error) return toast(errMsg(error), 'bad');
      toast('Organizador excluído. Os eventos dele ficaram sem organizador.'); go('#/admin/organizadores');
    }
  }, {
    org: async fd => {
      const type = fd.get('person_type'), doc = digits(fd.get('document'));
      if (type === 'PF' ? !validCPF(doc) : !validCNPJ(doc)) return toast(type === 'PF' ? 'CPF inválido. Confira os números.' : 'CNPJ inválido. Confira os números.', 'bad');
      const body = { person_type: type, legal_name: String(fd.get('legal_name')).trim(), document: doc, email: String(fd.get('email')).trim().toLowerCase(), ...orgEditablePayload(fd) };
      if (isNew) {
        const row = must(await sb.from('organizers').insert(body).select('id,user_id').single());
        toast(row.user_id ? 'Organizador cadastrado e já vinculado à conta existente.' : 'Organizador cadastrado. Ele terá acesso ao criar a conta com este e-mail.');
        go('#/admin/organizador/' + row.id);
      } else {
        must(await sb.from('organizers').update(body).eq('id', o.id));
        toast('Alterações salvas.'); vAdminOrganizer(id);
      }
    },
    link: async fd => {
      must(await sb.from('events').update({ organizer_id: o.id }).eq('id', fd.get('event_id')));
      toast('Evento vinculado.'); vAdminOrganizer(id);
    }
  });
}

/* ================= início ================= */
async function start() {
  if (!configured) { renderNav(); return vSetup(); }
  const qs = new URLSearchParams(location.search);
  if (qs.get('error_description')) toast(qs.get('error_description'), 'bad');
  let booted = false, recovery = qs.has('recovery');
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    if (!booted) return;
    setTimeout(async () => {
      if (event === 'PASSWORD_RECOVERY') { await loadMe(session); return go('#/nova-senha'); }
      if (event === 'SIGNED_IN' && session?.user?.id !== me.user?.id) {
        await loadMe(session);
        let next = ''; try { next = sessionStorage.getItem('next') || ''; sessionStorage.removeItem('next'); } catch (_) {}
        return go(next || homeFor());
      }
      if (event === 'SIGNED_OUT') { await loadMe(null); return route(); }
      if (event === 'USER_UPDATED') { await loadMe(session); renderNav(); }
    }, 0);
  });
  const { data } = await sb.auth.getSession();
  await loadMe(data.session);
  booted = true;
  if (qs.has('code') && me.user && !recovery) {
    let next = ''; try { next = sessionStorage.getItem('next') || ''; sessionStorage.removeItem('next'); } catch (_) {}
    if (!location.hash || location.hash === '#/' || location.hash.startsWith('#/entrar')) history.replaceState(null, '', location.pathname + (next || homeFor()));
  }
  if (location.search) history.replaceState(null, '', location.pathname + location.hash);
  if (recovery && me.user) location.hash = '#/nova-senha';
  window.addEventListener('hashchange', route);
  route();
}
start();
