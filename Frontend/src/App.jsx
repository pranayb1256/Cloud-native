import { useState, useEffect, useRef } from 'react';
import { useAuth0 } from "@auth0/auth0-react";

// The new unique pivot: "Nexus Board" - Spatial Note Taking
function App() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [draggingNoteId, setDraggingNoteId] = useState(null);
  
  const boardRef = useRef(null);

  const {
    isLoading,
    isAuthenticated,
    getAccessTokenSilently,
    error,
    loginWithRedirect,
    logout,
    user,
  } = useAuth0();

  const API_URL = 'http://localhost:3000/api'; // Update to your EC2 IP when deploying

  const fetchNotes = async () => {
    if (!isAuthenticated) return;
    try {
      const token = await getAccessTokenSilently();
      const res = await fetch(`${API_URL}/notes`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setNotes(data || []);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchNotes();
    } else {
      setLoading(false);
    }
  }, [isAuthenticated]);

  const handleCreateNote = async (x, y) => {
    try {
      const token = await getAccessTokenSilently();
      const res = await fetch(`${API_URL}/notes`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          title: 'New Idea',
          content: 'Double click to edit...',
          x: x,
          y: y,
          color: ['#ff99c2', '#ffeb99', '#99e6ff', '#b3ff99', '#e099ff'][Math.floor(Math.random() * 5)]
        })
      });
      const newNote = await res.json();
      setNotes([...notes, newNote]);
    } catch (err) {
      console.error("Failed to create note", err);
    }
  };

  const handleUpdateNote = async (id, updates) => {
    try {
      const token = await getAccessTokenSilently();
      await fetch(`${API_URL}/notes/${id}`, {
        method: 'PUT',
        headers: { 
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(updates)
      });
    } catch (err) {
      console.error("Failed to update note", err);
    }
  };

  const handleBoardDoubleClick = (e) => {
    if (e.target === boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      handleCreateNote(x, y);
    }
  };

  const handlePointerDown = (id) => (e) => {
    e.target.setPointerCapture(e.pointerId);
    setDraggingNoteId(id);
  };

  const handlePointerMove = (e) => {
    if (!draggingNoteId) return;
    setNotes(prev => prev.map(note => 
      note._id === draggingNoteId 
      ? { ...note, x: note.x + e.movementX, y: note.y + e.movementY }
      : note
    ));
  };

  const handlePointerUp = (e) => {
    if (draggingNoteId) {
      const movedNote = notes.find(n => n._id === draggingNoteId);
      if (movedNote) {
        handleUpdateNote(movedNote._id, { x: movedNote.x, y: movedNote.y });
      }
      setDraggingNoteId(null);
    }
  };

  if (isLoading) return <div style={styles.center}>Loading Auth...</div>;

  if (!isAuthenticated) {
    return (
      <div style={styles.center}>
        <h1>🌌 Idea Nexus</h1>
        <p>A spatial thinking environment. Pivot from standard lists to a mind-map canvas.</p>
        <button style={styles.btnPrimary} onClick={() => loginWithRedirect()}>
          Login / Signup
        </button>
      </div>
    );
  }

  return (
    <div style={styles.appContainer}>
      <div style={styles.toolbar}>
        <h2>🌌 Idea Nexus</h2>
        <div style={{display: 'flex', gap: '1rem', alignItems: 'center'}}>
          <span>{user.email}</span>
          <button style={styles.btnDanger} onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}>
            Logout
          </button>
        </div>
      </div>
      
      <div 
        ref={boardRef}
        style={styles.board}
        onDoubleClick={handleBoardDoubleClick}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {!loading && notes.length === 0 && (
          <h3 style={styles.guideText}>Double click anywhere on the canvas to create a new thought.</h3>
        )}

        {notes.map(note => (
          <div
            key={note._id}
            onPointerDown={handlePointerDown(note._id)}
            style={{
              ...styles.noteCard,
              left: note.x,
              top: note.y,
              backgroundColor: note.color || '#fff'
            }}
          >
            <input 
              style={styles.noteTitle} 
              defaultValue={note.title}
              onBlur={(e) => handleUpdateNote(note._id, { title: e.target.value })}
              onClick={(e) => e.stopPropagation()}
            />
            <textarea 
              style={styles.noteContent} 
              defaultValue={note.content}
              onBlur={(e) => handleUpdateNote(note._id, { content: e.target.value })}
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const styles = {
  center: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', fontFamily: 'sans-serif' },
  appContainer: { display: 'flex', flexDirection: 'column', height: '100vh', margin: 0, fontFamily: 'sans-serif', overflow: 'hidden' },
  toolbar: { display: 'flex', justifyContent: 'space-between', padding: '1rem 2rem', background: '#2c3e50', color: 'white', alignItems: 'center', zIndex: 10 },
  board: { flex: 1, position: 'relative', background: '#f4F7F6', overflow: 'hidden', backgroundImage: 'radial-gradient(#ccc 1px, transparent 0)', backgroundSize: '20px 20px' },
  guideText: { position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', color: '#999', pointerEvents: 'none' },
  noteCard: { position: 'absolute', width: '220px', padding: '1rem', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.1)', cursor: 'grab', userSelect: 'none', touchAction: 'none' },
  noteTitle: { width: '100%', border: 'none', background: 'transparent', fontWeight: 'bold', fontSize: '1rem', marginBottom: '0.5rem', outline: 'none' },
  noteContent: { width: '100%', border: 'none', background: 'transparent', resize: 'none', minHeight: '80px', outline: 'none', fontSize: '0.9rem' },
  btnPrimary: { padding: '0.75rem 1.5rem', background: '#FF9900', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '1rem' },
  btnDanger: { padding: '0.5rem 1rem', background: '#d9534f', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer' }
};

export default App;
