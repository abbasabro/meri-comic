import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './providers/AuthProvider';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <AuthProvider>
    <App />
  </AuthProvider>,
);
