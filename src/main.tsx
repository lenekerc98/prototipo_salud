import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { syncBootReset } from './infrastructure/resetLocalOperations'
import { AppProvider } from './store/AppContext'

const { wasReset } = syncBootReset()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider bootWasReset={wasReset}>
      <App />
    </AppProvider>
  </React.StrictMode>,
)
