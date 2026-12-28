import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Home } from './pages/Home'
import { Explore, NotFound } from './pages/Explore'
import { Wizard } from './features/estimate/Wizard'
import './styles/main.scss'

const router = createHashRouter([{
  path: '/',
  element: <Layout />,
  children: [
    { index: true, element: <Home /> },
    { path: 'explore', element: <Explore /> },
    { path: 'estimate', element: <Wizard /> },
    { path: '*', element: <NotFound /> },
  ],
}])

const root = document.getElementById('root')
if (!root) throw new Error('缺少應用程式容器')
createRoot(root).render(<StrictMode><RouterProvider router={router} /></StrictMode>)
