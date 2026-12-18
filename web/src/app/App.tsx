import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DemoEndPage } from '../features/demo-end/DemoEndPage';
import { GiftPage } from '../features/gift/GiftPage';
import { LoadingPage } from '../features/loading/LoadingPage';
import { PaywallPage } from '../features/paywall/PaywallPage';
import { QuizPage } from '../features/quiz/QuizPage';
import { SuccessPage } from '../features/success/SuccessPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<QuizPage />} />
        <Route path="/loading" element={<LoadingPage />} />
        <Route path="/gift" element={<GiftPage />} />
        <Route path="/paywall" element={<PaywallPage />} />
        <Route path="/success" element={<SuccessPage />} />
        <Route path="/app" element={<DemoEndPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
