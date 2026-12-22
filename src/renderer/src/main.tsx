import { createRoot } from 'react-dom/client'
import App from './App'
import Overlay from './overlay/Overlay'
import './styles.css'

const params = new URLSearchParams(window.location.search)
const isOverlay = params.get('overlay') === '1'

if (isOverlay) document.body.classList.add('overlay-body')
else document.body.classList.add('app-body')

const container = document.getElementById('root')
if (container) {
  createRoot(container).render(isOverlay ? <Overlay /> : <App />)
}
