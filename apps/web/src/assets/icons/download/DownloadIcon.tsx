import type { FC, SVGProps } from "react";

const DownloadIcon: FC<SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 16 16"
    width={props.width || 19}
    height={props.height || 19}
    fill="none"
    {...props}
  >
    <path d="M0 0h16v16H0z" fill="none" />
    <path
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.4"
      d="m3.25 13.25h9m-8.5-6.5 4 3.5 4-3.5m-4-5v8.5"
    />
  </svg>
);

export default DownloadIcon;
