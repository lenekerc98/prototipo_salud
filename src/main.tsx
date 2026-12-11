import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/app/App'
import './index.css'
import { syncBootReset } from '@/app/resetLocalOperations'
import { AppProvider } from '@/app/providers/AppContext'

const { wasReset } = syncBootReset()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProvider bootWasReset={wasReset}>
      <App />
    </AppProvider>
  </React.StrictMode>,
)
