import { requestExpandedMode } from '@devvit/web/client';
import './splash.css';

document.getElementById('start-button')?.addEventListener('click', (event) => {
  requestExpandedMode(event, 'game');
});
