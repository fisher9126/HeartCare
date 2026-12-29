import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initTheme } from './lib/theme';

// Áp dụng giao diện Sáng/Tối trước khi render để không nháy màn hình
initTheme();

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
