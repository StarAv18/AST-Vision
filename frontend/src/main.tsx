import { createRoot } from 'react-dom/client'
import { FlaskConical, ScanLine } from 'lucide-react'
import { Workspace } from './pages/Workspace'
import { BenchmarkPage, Home, Methodology } from './pages/Reference'
import './style.css'

const route = window.location.pathname.replace(/\/$/, '') || '/'
const nav = [['Workspace', '/workspace'], ['Benchmark', '/benchmark'], ['Methodology', '/methodology']]
const content = route === '/' ? <Home/> : route === '/workspace' ? <Workspace/>
  : route === '/benchmark' ? <BenchmarkPage/> : route === '/methodology' ? <Methodology/>
  : <main className="shell reference" id="main"><h1>Page unavailable</h1><a href="/">Return to AST Vision</a></main>

createRoot(document.getElementById('root')!).render(<>
  <a className="skip-link" href="#main">Skip to content</a>
  <header className="topbar"><div className="shell nav-wrap">
    <a className="wordmark" href="/" aria-label="AST Vision home"><span><ScanLine size={22}/></span>AST Vision</a>
    <nav aria-label="Primary">{nav.map(([name, url]) => <a key={url} href={url}
      aria-current={route === url ? 'page' : undefined}>{name}</a>)}</nav>
    <span className="nav-caption"><FlaskConical size={15}/> Research workspace</span>
  </div></header>
  {content}
  <footer className="site-footer"><div className="shell"><span>AST Vision · Research use only</span>
    <span className="developer-credit">Developed by Aman kumar IITD</span>
    <a href="https://github.com/StarAv18/AST-Vision">Source and documentation ↗</a></div></footer>
</>)
