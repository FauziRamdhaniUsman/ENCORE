
export default function Loading() {
  return (
    <main className="flex min-h-[70vh] w-full flex-col items-center justify-center bg-[#090714] text-white">

      <h1 className="text-4xl font-black tracking-[3px]">
        EN<span className="text-[#a78bfa]">CORE</span>.
      </h1>

      <div className="mt-7 h-9 w-9 animate-spin rounded-full border-[3px] border-[#302747] border-t-[#a78bfa]" />

      <p className="mt-5 text-sm font-medium text-[#c4b5fd]">
        Loading...
      </p>

    </main>
  );
}
