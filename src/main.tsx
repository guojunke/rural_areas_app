import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './context/AuthContext'
import { exposeRefreshToNative } from './services/nativeBridge'
import { router } from './router'

// 刷新按钮不展示（会遮挡登录页 banner），能力以 window.BiyangApp.refresh() 暴露给安卓壳。
exposeRefreshToNative()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
)
