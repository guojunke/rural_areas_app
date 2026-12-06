import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './context/AuthContext'
import { router } from './router'
import { hydrateProgressOverrides } from './services/projectProgress'

// 在任何页面渲染前应用本机进度编辑记录，保证首页与各列表读取同一口径
hydrateProgressOverrides()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
