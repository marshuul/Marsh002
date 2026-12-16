import type { FC, SVGProps } from "react";

const AiMenuIcon: FC<SVGProps<SVGSVGElement>> = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    width={props.width || 19}
    height={props.height || 19}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.3"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="M4 5L16 5"></path>
    <path d="M4 12L20 12"></path>
    <path d="M4 19L12 19"></path>
  </svg>
);

export default AiMenuIcon;
