import './styles/main.css';
import { AvivShowdownApp } from './ui/app';

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Missing #app mount element');
}

new AvivShowdownApp(appRoot);
