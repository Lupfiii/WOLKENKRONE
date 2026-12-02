// Gemeinsame, synchronisierte Einkaufsliste.
import { Check, Home, Plus, Share2, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { GROUPS, formatQty, parseIngredientLine, shoppingShareText, shoppingTotals } from '../core/shopping';
import type { ShoppingItem } from '../core/model';
import { formatEuro } from '../core/stats';
import { addCustomShopping, deleteShopping, friendlyError, patchShopping } from '../data/repo';
import { useAppState } from '../data/store';
import { Confirm, Empty, Sheet, SwipeRow, TopBar } from '../ui/components';
import { haptic } from '../ui/feedback';
import { toast } from '../ui/toast';
import { DiscoverTabs } from './Discover';

export function ShoppingScreen() {
  const s = useAppState();
  const [text, setText] = useState('');
  const [edit, setEdit] = useState<ShoppingItem | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const totals = shoppingTotals(s.shopping);
  const groups = useMemo(() => {
    const open = s.shopping.filter(i => !i.checked && !i.have);
    return GROUPS.map(g => ({ g, items: open.filter(i => i.group === g).sort((a, b) => a.name.localeCompare(b.name, 'de')) })).filter(x => x.items.length);
  }, [s.shopping]);
  const done = s.shopping.filter(i => i.checked || i.have).sort((a, b) => b.updatedAt - a.updatedAt);

  async function add() {
    const parsed = parseIngredientLine(text);
    if (!parsed) return;
    try {
      await addCustomShopping(parsed.name, parsed.qty, parsed.unit);
      setText('');
      haptic();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  }

  async function share() {
    const t = shoppingShareText(s.shopping, s.duo?.name ?? 'FOOD DUO');
    try {
      if (navigator.share) await navigator.share({ title: 'Einkaufsliste', text: t });
      else {
        await navigator.clipboard.writeText(t);
        toast('Liste kopiert', 'success');
      }
    } catch {
      /* abgebrochen */
    }
  }

  return (
    <div className="page">
      <TopBar title="Einkaufsliste" kicker={`${totals.open} offen · ${totals.done} erledigt`} right={<button className="icon-btn" aria-label="Liste teilen" onClick={share} disabled={!totals.open}><Share2 size={19} /></button>} />
      <DiscoverTabs active="shopping" />
      <form className="row" style={{ marginBottom: 16 }} onSubmit={e => { e.preventDefault(); void add(); }}>
        <input className="input grow" value={text} onChange={e => setText(e.target.value)} placeholder="z. B. 2 Avocados oder 500 g Mehl" aria-label="Produkt hinzufügen" maxLength={100} />
        <button className="icon-btn" style={{ width: 50, height: 50, background: 'var(--terracotta)', color: '#fff' }} type="submit" aria-label="Hinzufügen" disabled={!text.trim()}><Plus size={22} /></button>
      </form>
      {totals.estOpen > 0 && (
        <div className="card soft row-between" style={{ marginBottom: 16 }}>
          <span className="small muted">Geschätzte Kosten (offen)</span>
          <strong className="big-num" style={{ fontSize: 22 }}>{formatEuro(totals.estOpen)}</strong>
        </div>
      )}
      {s.shopping.length === 0 ? (
        <Empty art="🛒" title="Die Liste ist leer" text="Füge Produkte hinzu oder übernimm Zutaten direkt aus einem Rezept – Mengen werden automatisch zusammengeführt." />
      ) : (
        <div className="stack-l">
          {groups.map(({ g, items }) => (
            <section key={g} className="stack-s">
              <div className="kicker">{g}</div>
              {items.map(i => (
                <SwipeRow key={i.id} onSwipe={() => deleteShopping([i.id])}>
                  <ShoppingRow item={i} onEdit={() => setEdit(i)} />
                </SwipeRow>
              ))}
            </section>
          ))}
          {done.length > 0 && (
            <section className="stack-s">
              <div className="row-between"><div className="kicker">Erledigt & vorhanden</div><button className="link-btn" onClick={() => setClearOpen(true)}>Aufräumen</button></div>
              {done.map(i => <ShoppingRow key={i.id} item={i} onEdit={() => setEdit(i)} />)}
            </section>
          )}
          <p className="tiny muted center">Tipp: Nach links wischen zum Löschen · Änderungen erscheinen sofort auf beiden Geräten.</p>
        </div>
      )}
      <EditSheet item={edit} onClose={() => setEdit(null)} />
      <Confirm open={clearOpen} onClose={() => setClearOpen(false)} title="Erledigte entfernen?" text={`${done.length} abgehakte bzw. vorhandene Positionen werden gelöscht.`} confirmLabel="Entfernen" onConfirm={() => deleteShopping(done.map(i => i.id))} />
    </div>
  );
}

function ShoppingRow({ item, onEdit }: { item: ShoppingItem; onEdit: () => void }) {
  const off = item.checked || item.have;
  return (
    <div className="row" style={{ padding: '10px 12px', borderRadius: 16, background: 'var(--surface)', boxShadow: off ? 'none' : 'var(--shadow-1)', opacity: off ? 0.6 : 1 }}>
      <button
        aria-label={item.checked ? 'Als offen markieren' : 'Abhaken'}
        onClick={() => { haptic(); patchShopping(item.id, { checked: !item.checked, have: false }); }}
        style={{ width: 30, height: 30, borderRadius: 10, flexShrink: 0, display: 'grid', placeItems: 'center', background: item.checked ? 'var(--olive)' : 'transparent', boxShadow: item.checked ? 'none' : 'inset 0 0 0 2px var(--line)', color: '#fff', transition: 'all 0.2s var(--spring)' }}
      >
        {item.checked && <Check size={18} strokeWidth={3} />}
      </button>
      <button className="grow" style={{ textAlign: 'left' }} onClick={onEdit}>
        <div style={{ fontWeight: 700, textDecoration: item.checked ? 'line-through' : undefined }}>{item.name}</div>
        <div className="tiny muted ellipsis">
          {[item.qty != null || item.unit ? formatQty(item.qty, item.unit) : null, item.estCost != null ? `≈ ${formatEuro(item.estCost)}` : null, item.sources.length ? `für ${item.sources.map(x => x.title).join(', ')}` : null, item.have ? 'schon zu Hause' : null].filter(Boolean).join(' · ')}
        </div>
      </button>
      <button aria-label={item.have ? 'Nicht vorhanden' : 'Schon zu Hause'} className={`icon-btn ghost${item.have ? ' active' : ''}`} style={{ width: 36, height: 36, color: item.have ? 'var(--olive)' : 'var(--muted)' }} onClick={() => { haptic(); patchShopping(item.id, { have: !item.have, checked: false }); }}>
        <Home size={18} />
      </button>
    </div>
  );
}

function EditSheet({ item, onClose }: { item: ShoppingItem | null; onClose: () => void }) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [unit, setUnit] = useState('');
  const [cost, setCost] = useState('');
  const [group, setGroup] = useState<string>('Sonstiges');
  const [lastId, setLastId] = useState<string | null>(null);
  if (item && item.id !== lastId) {
    setLastId(item.id);
    setName(item.name);
    setQty(item.qty?.toString().replace('.', ',') ?? '');
    setUnit(item.unit);
    setCost(item.estCost?.toString().replace('.', ',') ?? '');
    setGroup(item.group);
  }
  const num = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);
  return (
    <Sheet open={!!item} onClose={() => { setLastId(null); onClose(); }} label="Position bearbeiten">
      {item && (
        <div className="stack">
          <h2>Bearbeiten</h2>
          <label className="field"><span>Produkt</span><input className="input" value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
          <div className="grid-2">
            <label className="field"><span>Menge</span><input className="input" inputMode="decimal" value={qty} onChange={e => setQty(e.target.value)} /></label>
            <label className="field"><span>Einheit</span><input className="input" value={unit} maxLength={16} onChange={e => setUnit(e.target.value)} /></label>
          </div>
          <label className="field"><span>Geschätzter Preis</span><div className="input-adorn"><input className="input" inputMode="decimal" value={cost} onChange={e => setCost(e.target.value)} /><span className="adorn">€</span></div></label>
          <div className="field"><span>Warengruppe</span><div className="chips wrap">{GROUPS.map(g => <button key={g} className={`chip${group === g ? ' on' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}</div></div>
          <div className="row">
            <button className="btn danger" onClick={() => { deleteShopping([item.id]); setLastId(null); onClose(); }} aria-label="Löschen"><Trash2 size={18} /></button>
            <button className="btn primary grow" onClick={() => {
              const q = num(qty);
              const c = num(cost);
              if (!name.trim() || (q != null && !(q >= 0)) || (c != null && !(c >= 0))) return toast('Bitte gültige Werte eingeben.', 'error');
              patchShopping(item.id, { name: name.trim(), qty: q, unit: unit.trim(), estCost: c, group });
              setLastId(null);
              onClose();
            }}>Speichern</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
