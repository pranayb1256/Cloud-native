import React from 'react'
import ReactDOM from 'react-dom/client'
import { Auth0Provider } from '@auth0/auth0-react'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Auth0Provider
      domain="dev-o05tr0k74su6r1as.jp.auth0.com"
      clientId="2hkOvapMs9TmEwvIBUBkiAMMAMuZaIrg"
      authorizationParams={{
        redirect_uri: window.location.origin,
        audience: "https://cloudnotes-api.com"
      }}
    >
      <App />
    </Auth0Provider>
  </React.StrictMode>,
)
