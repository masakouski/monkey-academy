import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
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
        <Route path="/paywall" element={<PaywallPage />} />
        <Route path="/success" element={<SuccessPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
