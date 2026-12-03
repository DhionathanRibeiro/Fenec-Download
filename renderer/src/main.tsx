import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import './styles.css'
import { App } from './App'
import { Quick } from './views/Quick'

// A mesma página serve a janela principal e a barra de download rápido (#quick).
const quick = location.hash === '#quick'

createRoot(document.getElementById('root')!).render(<StrictMode>{quick ? <Quick /> : <App />}</StrictMode>)
