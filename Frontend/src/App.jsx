import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth0 } from '@auth0/auth0-react';

// ─── Constants ───────────────────────────────────────────────────────────────
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

const COLUMNS = [
  { id: 'backlog',     label: '📋 Backlog',     color: '#6c757d' },
  { id: 'sprint',      label: '🚀 Sprint',      color: '#0d6efd' },
  { id: 'in-progress', label: '⚙️ In Progress', color: '#fd7e14' },
  { id: 'review',      label: '🔍 Review',      color: '#6f42c1' },
  { id: 'done',        label: '✅ Done',         color: '#198754' },
];

const PRIORITIES = [
  { id: 'critical', label: '🔴 Critical', color: '#dc3545' },
  { id: 'high',     label: '🟠 High',     color: '#fd7e14' },
  { id: 'medium',   label: '🟡 Medium',   color: '#ffc107' },
  { id: 'low',      label: '🟢 Low',      color: '#198754' },
];

const priorityMap = Object.fromEntries(PRIORITIES.map(p => [p.id, p]));

// ─── Helper: is a due date overdue? ──────────────────────────────────────────
function isOverdue(dueDate, status) {
  if (!dueDate || status === 'done') return false;
  return new Date(dueDate) < new Date();
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ─── Card Modal ───────────────────────────────────────────────────────────────
function CardModal({ card, onSave, onClose }) {
  const [form, setForm] = useState({
    title: card?.title || '',
    description: card?.description || '',
    status: card?.status || 'backlog',
    priority: card?.priority || 'medium',
    dueDate: card?.dueDate ? new Date(card.dueDate).toISOString().split('T')[0] : '',
    tags: card?.tags?.join(', ') || '',
  });

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    onSave({
      ...form,
      tags: form.tags.split(',').map(t => t.trim()).filter(Boolean),
      dueDate: form.dueDate || null,
    });
  };

  return (
    <div style={s.modalOverlay} onClick={onClose}>
      <div style={s.modal} onClick={e => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 1.2rem', color: '#e2e8f0' }}>
          {card ? '✏️ Edit Card' : '➕ New Card'}
        </h3>
        <form onSubmit={handleSubmit}>
          <label style={s.label}>Title *</label>
          <input style={s.input} value={form.title} onChange={set('title')} placeholder="What needs to be done?" autoFocus />

          <label style={s.label}>Description</label>
          <textarea style={{ ...s.input, minHeight: '80px', resize: 'vertical' }} value={form.description} onChange={set('description')} placeholder="Add details..." />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={s.label}>Column</label>
              <select style={s.select} value={form.status} onChange={set('status')}>
                {COLUMNS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label style={s.label}>Priority</label>
              <select style={s.select} value={form.priority} onChange={set('priority')}>
                {PRIORITIES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
          </div>

          <label style={s.label}>Due Date</label>
          <input style={s.input} type="date" value={form.dueDate} onChange={set('dueDate')} />

          <label style={s.label}>Tags <span style={{ color: '#718096', fontSize: '0.8rem' }}>(comma-separated)</span></label>
          <input style={s.input} value={form.tags} onChange={set('tags')} placeholder="e.g. frontend, bug, auth" />

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
            <button type="button" style={s.btnSecondary} onClick={onClose}>Cancel</button>
            <button type="submit" style={s.btnPrimary}>
              {card ? 'Save Changes' : 'Create Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Kanban Card ──────────────────────────────────────────────────────────────
function KanbanCard({ card, onEdit, onDelete, onMoveLeft, onMoveRight, colIndex }) {
  const pr = priorityMap[card.priority] || priorityMap.medium;
  const overdue = isOverdue(card.dueDate, card.status);

  return (
    <div style={s.card}>
      {/* Priority stripe */}
      <div style={{ height: '4px', borderRadius: '6px 6px 0 0', background: pr.color, margin: '-1rem -1rem 0.75rem' }} />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
        <p style={s.cardTitle}>{card.title}</p>
        <div style={{ display: 'flex', gap: '0.25rem', flexShrink: 0 }}>
          <button style={s.iconBtn} title="Edit" onClick={() => onEdit(card)}>✏️</button>
          <button style={{ ...s.iconBtn, color: '#fc8181' }} title="Delete" onClick={() => onDelete(card._id)}>🗑️</button>
        </div>
      </div>

      {card.description && (
        <p style={s.cardDesc}>{card.description.length > 90 ? card.description.slice(0, 90) + '…' : card.description}</p>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', margin: '0.5rem 0' }}>
        <span style={{ ...s.badge, background: pr.color + '33', color: pr.color }}>{pr.label}</span>
        {card.tags?.map(tag => (
          <span key={tag} style={s.tag}>#{tag}</span>
        ))}
      </div>

      {card.dueDate && (
        <p style={{ ...s.cardDate, color: overdue ? '#fc8181' : '#a0aec0' }}>
          {overdue ? '⚠️ Overdue: ' : '📅 '}{formatDate(card.dueDate)}
        </p>
      )}

      {card.attachmentUrl && (
        <a href={card.attachmentUrl} target="_blank" rel="noreferrer" style={s.attachLink}>📎 Attachment</a>
      )}

      {/* Move between columns */}
      <div style={{ display: 'flex', gap: '0.3rem', marginTop: '0.75rem' }}>
        {colIndex > 0 && (
          <button style={s.moveBtn} onClick={() => onMoveLeft(card)}>← Move Left</button>
        )}
        {colIndex < COLUMNS.length - 1 && (
          <button style={{ ...s.moveBtn, marginLeft: 'auto' }} onClick={() => onMoveRight(card)}>Move Right →</button>
        )}
      </div>
    </div>
  );
}

// ─── Stats Bar ────────────────────────────────────────────────────────────────
function StatsBar({ stats }) {
  if (!stats) return null;
  return (
    <div style={s.statsBar}>
      {[
        { label: 'Total Cards', value: stats.total, color: '#90cdf4' },
        { label: 'Done', value: stats.done, color: '#68d391' },
        { label: 'Completion', value: `${stats.completionRate}%`, color: '#faf089' },
        { label: 'Overdue', value: stats.overdue, color: stats.overdue > 0 ? '#fc8181' : '#a0aec0' },
      ].map(({ label, value, color }) => (
        <div key={label} style={s.statItem}>
          <span style={{ ...s.statValue, color }}>{value}</span>
          <span style={s.statLabel}>{label}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const { isLoading, isAuthenticated, getAccessTokenSilently, loginWithRedirect, logout, user } = useAuth0();

  const [cards, setCards] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [modalState, setModalState] = useState(null); // null | { mode:'create'|'edit', card?: {} }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ── Auth helper ────────────────────────────────────────────────────────────
  const authFetch = useCallback(async (url, options = {}) => {
    let token;
    try {
      token = await getAccessTokenSilently();
    } catch (err) {
      setError('Session expired. Please log in again.');
      throw err;
    }
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  }, [getAccessTokenSilently]);

  // ── Fetch cards & stats ───────────────────────────────────────────────────
  const fetchAll = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (filterPriority) params.set('priority', filterPriority);

      const [cardsRes, statsRes] = await Promise.all([
        authFetch(`${API_URL}/cards?${params}`),
        authFetch(`${API_URL}/stats`),
      ]);
      const [cardsData, statsData] = await Promise.all([cardsRes.json(), statsRes.json()]);
      setCards(Array.isArray(cardsData) ? cardsData : []);
      setStats(statsData);
    } catch (err) {
      setError('Failed to load board data.');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, authFetch, search, filterPriority]);

  useEffect(() => {
    if (isAuthenticated) fetchAll();
    else setLoading(false);
  }, [isAuthenticated, fetchAll]);

  // ── CRUD ───────────────────────────────────────────────────────────────────
  const handleSaveCard = async (formData) => {
    try {
      const isEdit = !!modalState?.card?._id;
      const url = isEdit ? `${API_URL}/cards/${modalState.card._id}` : `${API_URL}/cards`;
      await authFetch(url, { method: isEdit ? 'PUT' : 'POST', body: JSON.stringify(formData) });
      setModalState(null);
      await fetchAll();
    } catch {
      setError('Failed to save card. Please try again.');
    }
  };

  const handleDeleteCard = async (id) => {
    if (!window.confirm('Delete this card?')) return;
    try {
      await authFetch(`${API_URL}/cards/${id}`, { method: 'DELETE' });
      await fetchAll();
    } catch {
      setError('Failed to delete card.');
    }
  };

  const handleMoveCard = async (card, direction) => {
    const colIndex = COLUMNS.findIndex(c => c.id === card.status);
    const newStatus = COLUMNS[colIndex + direction]?.id;
    if (!newStatus) return;
    try {
      await authFetch(`${API_URL}/cards/${card._id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
      await fetchAll();
    } catch {
      setError('Failed to move card.');
    }
  };

  // ── Filtered per-column cards ─────────────────────────────────────────────
  const cardsByCol = (colId) => cards.filter(c => c.status === colId);

  // ── Auth Loading ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div style={s.center}>
        <div style={s.spinner} />
        <p style={{ color: '#a0aec0', marginTop: '1rem' }}>Authenticating…</p>
      </div>
    );
  }

  // ── Unauthenticated landing ───────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div style={s.landing}>
        <div style={s.landingCard}>
          <h1 style={s.landingTitle}>⚡ NexusFlow</h1>
          <p style={s.landingSubtitle}>
            Cloud-native sprint board. Plan, track and ship with full cloud power —
            Auth0 security, MongoDB persistence, and S3 file attachments built in.
          </p>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center', margin: '1.5rem 0' }}>
            {['🔐 Auth0 SSO', '🗄️ MongoDB Atlas', '☁️ AWS S3', '🚀 EC2 Hosted'].map(f => (
              <span key={f} style={s.featurePill}>{f}</span>
            ))}
          </div>
          <button style={s.btnLogin} onClick={() => loginWithRedirect()}>
            Get Started →
          </button>
        </div>
      </div>
    );
  }

  // ── Authenticated board ────────────────────────────────────────────────────
  return (
    <div style={s.app}>
      {/* ── Toolbar ─── */}
      <header style={s.toolbar}>
        <h1 style={s.brand}>⚡ NexusFlow</h1>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flex: 1, maxWidth: '600px' }}>
          <input
            style={s.searchInput}
            placeholder="🔍 Search cards…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select style={s.filterSelect} value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
            <option value="">All Priorities</option>
            {PRIORITIES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button style={s.btnAdd} onClick={() => setModalState({ mode: 'create' })}>+ New Card</button>
          <span style={{ color: '#a0aec0', fontSize: '0.85rem' }}>{user.email}</span>
          <button style={s.btnLogout} onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}>
            Logout
          </button>
        </div>
      </header>

      {/* ── Stats Bar ─── */}
      <StatsBar stats={stats} />

      {/* ── Error banner ─── */}
      {error && (
        <div style={s.errorBanner}>
          <span>⚠️ {error}{error.includes('expired') && (
            <button style={{ ...s.dismissBtn, marginLeft: '0.5rem', textDecoration: 'underline' }} onClick={() => loginWithRedirect()}>
              Log in again
            </button>
          )}</span>
          <button style={s.dismissBtn} onClick={() => setError('')}>✕</button>
        </div>
      )}

      {/* ── Kanban Board ─── */}
      {loading ? (
        <div style={s.center}><div style={s.spinner} /></div>
      ) : (
        <div style={s.board}>
          {COLUMNS.map((col, colIndex) => {
            const colCards = cardsByCol(col.id);
            return (
              <div key={col.id} style={s.column}>
                <div style={{ ...s.columnHeader, borderColor: col.color }}>
                  <span>{col.label}</span>
                  <span style={{ ...s.colCount, background: col.color }}>{colCards.length}</span>
                </div>

                <div style={s.cardList}>
                  {colCards.length === 0 && (
                    <p style={s.emptyCol}>No cards here</p>
                  )}
                  {colCards.map(card => (
                    <KanbanCard
                      key={card._id}
                      card={card}
                      colIndex={colIndex}
                      onEdit={(c) => setModalState({ mode: 'edit', card: c })}
                      onDelete={handleDeleteCard}
                      onMoveLeft={(c) => handleMoveCard(c, -1)}
                      onMoveRight={(c) => handleMoveCard(c, +1)}
                    />
                  ))}
                </div>

                <button
                  style={s.addInCol}
                  onClick={() => setModalState({ mode: 'create', card: { status: col.id } })}
                >
                  + Add Card
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Card Modal ─── */}
      {modalState && (
        <CardModal
          card={modalState.card}
          onSave={handleSaveCard}
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = {
  // Layout
  app: { display: 'flex', flexDirection: 'column', height: '100vh', background: '#0f172a', fontFamily: "'Segoe UI', system-ui, sans-serif", color: '#e2e8f0', overflow: 'hidden' },
  center: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#0f172a' },

  // Landing
  landing: { display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)', padding: '2rem' },
  landingCard: { background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(12px)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '20px', padding: '3rem', maxWidth: '520px', textAlign: 'center' },
  landingTitle: { fontSize: '3rem', margin: '0 0 1rem', background: 'linear-gradient(90deg, #60a5fa, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' },
  landingSubtitle: { color: '#94a3b8', lineHeight: 1.7, fontSize: '1rem', margin: 0 },
  featurePill: { background: 'rgba(96,165,250,0.15)', color: '#60a5fa', border: '1px solid rgba(96,165,250,0.3)', borderRadius: '999px', padding: '0.3rem 0.9rem', fontSize: '0.85rem' },
  btnLogin: { padding: '0.85rem 2.5rem', background: 'linear-gradient(90deg, #3b82f6, #8b5cf6)', color: 'white', border: 'none', borderRadius: '10px', cursor: 'pointer', fontSize: '1.1rem', fontWeight: 600 },

  // Toolbar
  toolbar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1.5rem', background: '#1e293b', borderBottom: '1px solid #334155', flexWrap: 'wrap', zIndex: 20 },
  brand: { fontSize: '1.4rem', margin: 0, background: 'linear-gradient(90deg, #60a5fa, #a78bfa)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', whiteSpace: 'nowrap' },
  searchInput: { flex: 1, padding: '0.5rem 0.85rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#e2e8f0', fontSize: '0.9rem', outline: 'none' },
  filterSelect: { padding: '0.5rem 0.85rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#e2e8f0', fontSize: '0.85rem', cursor: 'pointer' },
  btnAdd: { padding: '0.5rem 1.1rem', background: 'linear-gradient(90deg, #3b82f6, #8b5cf6)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600, whiteSpace: 'nowrap' },
  btnLogout: { padding: '0.5rem 1rem', background: '#dc2626', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem' },

  // Stats bar
  statsBar: { display: 'flex', gap: '0', background: '#1e293b', borderBottom: '1px solid #334155' },
  statItem: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0.6rem 1.5rem', borderRight: '1px solid #334155' },
  statValue: { fontWeight: 700, fontSize: '1.2rem' },
  statLabel: { color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em' },

  // Error
  errorBanner: { background: '#7f1d1d', color: '#fca5a5', padding: '0.6rem 1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  dismissBtn: { background: 'transparent', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1rem' },

  // Board
  board: { display: 'flex', flex: 1, gap: '0', overflowX: 'auto', overflowY: 'hidden', padding: '1rem' },
  column: { display: 'flex', flexDirection: 'column', minWidth: '280px', maxWidth: '320px', flex: '0 0 auto', background: '#1e293b', borderRadius: '12px', margin: '0 0.5rem', overflow: 'hidden' },
  columnHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', borderBottom: '3px solid', background: '#0f172a', fontWeight: 700, fontSize: '0.9rem' },
  colCount: { borderRadius: '999px', padding: '0.15rem 0.6rem', fontSize: '0.75rem', fontWeight: 700, color: 'white' },
  cardList: { flex: 1, overflowY: 'auto', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' },
  emptyCol: { color: '#475569', textAlign: 'center', fontSize: '0.85rem', padding: '1rem 0', margin: 0 },
  addInCol: { margin: '0.5rem', padding: '0.5rem', background: 'transparent', border: '1px dashed #334155', borderRadius: '8px', color: '#64748b', cursor: 'pointer', fontSize: '0.85rem' },

  // Card
  card: { background: '#0f172a', border: '1px solid #334155', borderRadius: '10px', padding: '1rem', cursor: 'default' },
  cardTitle: { margin: 0, fontWeight: 600, fontSize: '0.9rem', wordBreak: 'break-word', flex: 1 },
  cardDesc: { color: '#94a3b8', fontSize: '0.82rem', margin: '0.25rem 0', lineHeight: 1.5 },
  cardDate: { fontSize: '0.78rem', margin: '0.25rem 0 0' },
  badge: { borderRadius: '999px', padding: '0.15rem 0.55rem', fontSize: '0.72rem', fontWeight: 600 },
  tag: { background: '#1e3a5f', color: '#93c5fd', borderRadius: '999px', padding: '0.15rem 0.55rem', fontSize: '0.72rem' },
  attachLink: { color: '#60a5fa', fontSize: '0.8rem', textDecoration: 'none' },
  iconBtn: { background: 'transparent', border: 'none', cursor: 'pointer', padding: '2px', fontSize: '0.9rem', lineHeight: 1 },
  moveBtn: { background: '#1e293b', border: '1px solid #334155', color: '#94a3b8', borderRadius: '6px', padding: '0.25rem 0.6rem', fontSize: '0.72rem', cursor: 'pointer' },

  // Modal
  modalOverlay: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem' },
  modal: { background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', padding: '1.5rem', width: '100%', maxWidth: '520px', maxHeight: '90vh', overflowY: 'auto' },
  label: { display: 'block', color: '#94a3b8', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem', marginTop: '1rem' },
  input: { width: '100%', padding: '0.6rem 0.85rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#e2e8f0', fontSize: '0.9rem', boxSizing: 'border-box', outline: 'none', fontFamily: 'inherit' },
  select: { width: '100%', padding: '0.6rem 0.85rem', background: '#0f172a', border: '1px solid #334155', borderRadius: '8px', color: '#e2e8f0', fontSize: '0.9rem', cursor: 'pointer', boxSizing: 'border-box' },
  btnPrimary: { padding: '0.65rem 1.5rem', background: 'linear-gradient(90deg, #3b82f6, #8b5cf6)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 },
  btnSecondary: { padding: '0.65rem 1.5rem', background: 'transparent', border: '1px solid #334155', color: '#94a3b8', borderRadius: '8px', cursor: 'pointer' },

  // Spinner
  spinner: { width: '40px', height: '40px', border: '4px solid #334155', borderTopColor: '#60a5fa', borderRadius: '50%', animation: 'spin 0.8s linear infinite' },
};
