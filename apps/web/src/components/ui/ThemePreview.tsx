import type { Theme } from "../../lib/preferences";

/** The same miniature workspace preview in Settings and account setup. */
export default function ThemePreview({ theme }: { theme: Theme }) {
  return (
    <>
      {theme === "system" && (
        <>
          <div className="absolute top-[4px] left-[4px] w-[34px] h-[calc(100%_-_8px)] bg-[#242424] border border-[#303030] rounded-[7px]" />
          <div className="absolute top-[4px] left-[42px] w-[calc(100%_-_46px)] h-[12px] bg-[#242424] border border-[#303030] rounded-[7px]" />
          <div className="absolute top-[20px] left-[42px] w-[calc(100%_-_46px)] h-[30px] bg-[#242424] border border-[#303030] rounded-[7px]" />
          <div className="absolute top-0 left-1/2 w-1/2 h-full bg-[#f3f3f3] outline-1 outline-[#fff] overflow-hidden">
            <div className="absolute top-[4px] left-0 w-[calc(100%_-_4px)] h-[12px] bg-[#fff] border border-[#d4d4d4] border-l-transparent rounded-tr-[7px] rounded-br-[7px]" />
            <div className="absolute top-[20px] left-0 w-[calc(100%_-_4px)] h-[30px] bg-[#fff] border border-[#d4d4d4] border-l-transparent rounded-tr-[7px] rounded-br-[7px]" />
          </div>
        </>
      )}
      {theme === "light" && (
        <>
          <div className="absolute top-[4px] left-[4px] w-[34px] h-[calc(100%_-_8px)] bg-[#fff] border border-[#d4d4d4] rounded-[7px]" />
          <div className="absolute top-[4px] left-[42px] w-[calc(100%_-_46px)] h-[12px] bg-[#fff] border border-[#d4d4d4] rounded-[7px]" />
          <div className="absolute top-[20px] left-[42px] w-[calc(100%_-_46px)] h-[30px] bg-[#fff] border border-[#d4d4d4] rounded-[7px]" />
        </>
      )}
      {theme === "dark" && (
        <>
          <div className="absolute top-[4px] left-[4px] w-[34px] h-[calc(100%_-_8px)] bg-[#242424] border border-[#303030] rounded-[7px]" />
          <div className="absolute top-[4px] left-[42px] w-[calc(100%_-_46px)] h-[12px] bg-[#242424] border border-[#303030] rounded-[7px]" />
          <div className="absolute top-[20px] left-[42px] w-[calc(100%_-_46px)] h-[30px] bg-[#242424] border border-[#303030] rounded-[7px]" />
        </>
      )}
    </>
  );
}
