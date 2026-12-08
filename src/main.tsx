import {createRoot} from 'react-dom/client';
import {installKampusApiFetchBridge} from './config/api';
import App from './App.tsx';
import './index.css';

installKampusApiFetchBridge();

createRoot(document.getElementById('root')!).render(<App />);
