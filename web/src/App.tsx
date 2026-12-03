import { BrowserRouter, Route, Routes } from 'react-router';

// 화면 라우트는 FE-02 이후에 추가한다.
export function App() {
  return (
    <BrowserRouter>
      <main className="content">
        <Routes>
          <Route path="*" element={null} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
