import type { ReactNode, SVGProps } from "react";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  size?: number;
}

function Icon({ size = 18, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

export function HeartIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Icon {...props}>
      <path
        fill={filled ? "currentColor" : "none"}
        d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10Z"
      />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </Icon>
  );
}

export function MoreIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v11" />
      <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
      <path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </Icon>
  );
}

export function BookmarkIcon({ filled = false, ...props }: IconProps & { filled?: boolean }) {
  return (
    <Icon {...props}>
      <path fill={filled ? "currentColor" : "none"} d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function PenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </Icon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />
    </Icon>
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" />
    </Icon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
    </Icon>
  );
}

export function ExternalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 5h5v5" />
      <path d="M19 5l-8 8" />
      <path d="M18 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4" />
    </Icon>
  );
}

export function RssIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 5a14 14 0 0 1 14 14" />
      <path d="M5 11a8 8 0 0 1 8 8" />
      <circle cx="6" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </Icon>
  );
}

export function MapPinIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </Icon>
  );
}

export function YenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m7 4 5 7 5-7M12 11v9M8 13h8M8 16.5h8" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

export function WifiIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.5a7.8 7.8 0 0 1 11 0M9.5 15.5a3.5 3.5 0 0 1 5 0" />
      <circle cx="12" cy="18.5" r="1" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function PlugIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M9 3.5v4M15 3.5v4M6.5 7.5h11v3a5.5 5.5 0 0 1-11 0v-3ZM12 16v4.5" />
    </Icon>
  );
}

export function ParkingIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="4" width="16" height="16" rx="3" />
      <path d="M10 16.5v-9h3a2.75 2.75 0 0 1 0 5.5h-3" />
    </Icon>
  );
}

export function SwingIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 20.5 6.5 4h11l3 16.5M9.5 4v10.5M14.5 4v10.5M8.5 14.5h7" />
    </Icon>
  );
}

export function BucketIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 10h14l-2 10.5H7L5 10ZM6.5 10a5.5 5.5 0 0 1 11 0" />
    </Icon>
  );
}

export function CupIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V9ZM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5v2.5M12 3.5v2.5" />
    </Icon>
  );
}

export function DoorIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 20.5V4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16M4 20.5h16" />
      <circle cx="14.5" cy="12.5" r="0.9" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function FilterIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m15 6-6 6 6 6" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m9 6 6 6-6 6" />
    </Icon>
  );
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12.2 2.4 2.4 4.6-4.8" />
    </Icon>
  );
}

export function WarningIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4 2.8 19.5h18.4L12 4Z" />
      <path d="M12 10v4.5" />
      <circle cx="12" cy="17" r="0.9" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function ErrorIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </Icon>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5" />
      <circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function SortIcon({ direction, ...props }: IconProps & { direction?: "asc" | "desc" }) {
  return (
    <Icon {...props}>
      <path d="m8 9 4-4 4 4" opacity={direction === "desc" ? 0.3 : 1} />
      <path d="m8 15 4 4 4-4" opacity={direction === "asc" ? 0.3 : 1} />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m5.5 12.5 4 4 9-9" />
    </Icon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </Icon>
  );
}

export function BalloonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15c-3.5 0-6-3-6-6.5a6 6 0 0 1 12 0c0 3.5-2.5 6.5-6 6.5ZM10.7 17 12 15l1.3 2h-2.6ZM12 17c0 2-2 1.8-2 3.2 0 .8.6 1.3 1.5 1.3M12 5.5a3 3 0 0 1 3 3" />
    </Icon>
  );
}

export function WeekendIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4" y="5.5" width="16" height="14" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
      <path fill="currentColor" d="M11.2 14h1.6v1.6h-1.6zM15.2 14h1.6v1.6h-1.6z" />
    </Icon>
  );
}

export function FlowerIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 12.5c-2.8 0-4.5-1.9-4.5-4.5V4l2.4 1.7L12 3l2.1 2.7L16.5 4v4c0 2.6-1.7 4.5-4.5 4.5ZM12 12.5v8.5M12 21c0-3-2-4.8-5.5-4.8C6.5 19.2 8.5 21 12 21ZM12 21c0-3 2-4.8 5.5-4.8C17.5 19.2 15.5 21 12 21Z" />
    </Icon>
  );
}

export function UmeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8.45 7.12a3.55 3.55 0 0 1 7.1 0 3.55 3.55 0 0 1 2.19 6.74A3.55 3.55 0 0 1 12 18.03a3.55 3.55 0 0 1-5.74-4.17 3.55 3.55 0 0 1 2.19-6.74Z" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function SakuraIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M10.24 9.57Q7.95 6.79 10.23 3.28L12 4.8l1.77-1.52Q16.05 6.79 13.76 9.57 15.71 6.54 19.75 7.62l-.9 2.16 1.99 1.21Q18.21 14.24 14.85 12.93q3.49.91 3.71 5.09l-2.33-.2-.53 2.28Q11.79 18.6 12 15q.21 3.6-3.7 5.1l-.53-2.28-2.33.2Q5.66 13.84 9.15 12.93 5.79 14.24 3.16 10.99l1.99-1.21-.9-2.16Q8.29 6.54 10.24 9.57Z" />
    </Icon>
  );
}

export function TreeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 9.5V21M12 14l2.8-2.8M12 16l-2.2-2.2M8.5 21h7" />
      <path d="M8.5 17a4.2 4.2 0 0 1-2.8-7.3 6.3 6.3 0 0 1 12.6 0A4.2 4.2 0 0 1 15.5 17Z" />
    </Icon>
  );
}

export function ChildHouseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m3.5 11.5 8.5-8 8.5 8M6 9.5v11h12v-11M9 20.5V19a3 3 0 0 1 6 0v1.5" />
      <circle cx="12" cy="12.3" r="1.9" />
    </Icon>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 7c-2-1.5-4.5-2-8.5-2v13c4 0 6.5.5 8.5 2 2-1.5 4.5-2 8.5-2V5c-4 0-6.5.5-8.5 2ZM12 7v13" />
    </Icon>
  );
}

export function AreaMapIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2ZM9 4.5v13M15 6.5v13" />
    </Icon>
  );
}

export function CommunityIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 20.5h17M5.5 20.5v-9M18.5 20.5v-9M3.5 11.5 12 5l8.5 6.5ZM9.5 20.5v-5h5v5" />
    </Icon>
  );
}
