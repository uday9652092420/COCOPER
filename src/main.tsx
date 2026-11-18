import { createRoot } from 'react-dom/client'
import { installCssVars } from './theme'
import './i18n'
import './shadcn.css'
import './styles/theme.css'
import './styles/financeTheme.css'
import App from './App'

installCssVars()

const root = createRoot(document.getElementById('app')!)
root.render(<App />)
