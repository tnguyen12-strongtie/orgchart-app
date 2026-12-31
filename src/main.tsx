import { createRoot } from 'react-dom/client'
import { loadChartFont } from './fonts'
import './styles.css'
import { App } from './ui/App'

const root = createRoot(document.getElementById('root')!)
loadChartFont().then(
  () => root.render(<App />),
  () => root.render(<p className="fatal">Không tải được font chữ của sơ đồ. Hãy tải lại trang.</p>),
)
