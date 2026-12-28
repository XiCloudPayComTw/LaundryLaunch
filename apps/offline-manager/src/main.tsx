import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles.scss';
import App from './App.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('找不到離線工具容器。');
createRoot(root).render(<StrictMode><App /></StrictMode>);
