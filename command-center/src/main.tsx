import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { bootstrapLiveDataset } from './services/api';

const root = createRoot(document.getElementById('root')!);

bootstrapLiveDataset().finally(() => {
  root.render(<App />);
});
