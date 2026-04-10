import { useState, useEffect } from 'react'
import { useAuth0 } from "@auth0/auth0-react";

function App() {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);

  const {
    isLoading,
    isAuthenticated,
    error,
    loginWithRedirect,
    logout,
    user,
  } = useAuth0();

  useEffect(() => {
    // Calling the local backend for now. Will map to AWS API Gateway/ALB later
    fetch('http://localhost:3000/api/notes')
      .then((res) => res.json())
      .then((data) => {
        setNotes(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (isLoading) return <div>Loading...</div>;

  return (
    <div style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
      <h1>☁️ CloudNotes Workspace</h1>
      <p>Secure, cloud-hosted notes powered by AWS.</p>

      {isAuthenticated ? (
        <>
          <p>Logged in as {user.email}</p>
          <button style={{ padding: '0.5rem 1rem', background: '#d9534f', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', marginBottom: '1rem'}} onClick={() => logout({ logoutParams: { returnTo: window.location.origin } })}>
            Logout
          </button>
        </>
      ) : (
        <>
          {error && <p>Error: {error.message}</p>}
          <button style={{ padding: '0.5rem 1rem', background: '#FF9900', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', marginRight: '1rem'}} onClick={() => loginWithRedirect({ authorizationParams: { screen_hint: "signup" } })}>
            Signup
          </button>
          <button style={{ padding: '0.5rem 1rem', background: '#0056b3', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer'}} onClick={() => loginWithRedirect()}>
            Login
          </button>
        </>
      )}
      
      <h2>My Notes</h2>
      {loading ? <p>Loading from EC2 Backend...</p> : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {notes.map(note => (
            <li key={note.id} style={{ border: '1px solid #ccc', margin: '1rem 0', padding: '1rem', borderRadius: '8px' }}>
              <h3>{note.title}</h3>
              <p>{note.content}</p>
            </li>
          ))}
        </ul>
      )}
      
    </div>
  )
}

export default App
