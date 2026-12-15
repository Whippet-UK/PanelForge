import { GifStoryStudio } from './components/GifStoryStudio';

export default function App() {
  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0D12]">
      <GifStoryStudio apiBase="/api" />
    </div>
  );
}
