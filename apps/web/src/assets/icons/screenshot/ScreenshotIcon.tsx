import type { FC, SVGProps } from "react";

const ScreenshotIcon: FC<SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={props.width || 19}
    height={props.height || 19}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <rect x="2.5" y="4" width="19" height="13" rx="2.5"></rect>
    <path d="M8.5 20.5h7"></path>
    <path d="M12 17.5v3"></path>
  </svg>
);

export default ScreenshotIcon;
