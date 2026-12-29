import {
  Activity01Icon as Activity01Shape,
  Agreement01Icon as Agreement01Shape,
  Agreement02Icon as Agreement02Shape,
  Alert02Icon as Alert02Shape,
  Analytics01Icon as Analytics01Shape,
  Archive01Icon as Archive01Shape,
  ArrowDown01Icon as ArrowDown01Shape,
  ArrowLeft01Icon as ArrowLeft01Shape,
  ArrowLeft02Icon as ArrowLeft02Shape,
  ArrowRight01Icon as ArrowRight01Shape,
  ArrowRight02Icon as ArrowRight02Shape,
  ArrowUpRight01Icon as ArrowUpRight01Shape,
  ArrowUp02Icon as ArrowUp02Shape,
  Attachment01Icon as Attachment01Shape,
  BalanceScaleIcon as BalanceScaleShape,
  BookOpen01Icon as BookOpen01Shape,
  Bookmark02Icon as Bookmark02Shape,
  Briefcase01Icon as Briefcase01Shape,
  Briefcase02Icon as Briefcase02Shape,
  BubbleChatIcon as BubbleChatShape,
  BubbleChatSparkIcon as BubbleChatSparkShape,
  Building03Icon as Building03Shape,
  Building06Icon as Building06Shape,
  CalculatorIcon as CalculatorShape,
  Calendar03Icon as Calendar03Shape,
  Call02Icon as Call02Shape,
  Cancel01Icon as Cancel01Shape,
  CancelCircleIcon as CancelCircleShape,
  Cash01Icon as Cash01Shape,
  ChartUpIcon as ChartUpShape,
  ChatBotIcon as ChatBotShape,
  CheckListIcon as CheckListShape,
  CheckmarkBadge01Icon as CheckmarkBadge01Shape,
  CheckmarkCircle02Icon as CheckmarkCircle02Shape,
  CircleArrowRight02Icon as CircleArrowRight02Shape,
  Clock01Icon as Clock01Shape,
  CloudUploadIcon as CloudUploadShape,
  Coins01Icon as Coins01Shape,
  CompassIcon as CompassShape,
  ComputerIcon as ComputerShape,
  ContractsIcon as ContractsShape,
  Copy01Icon as Copy01Shape,
  CreditCardIcon as CreditCardShape,
  CrownIcon as CrownShape,
  CustomerSupportIcon as CustomerSupportShape,
  DashboardSquare01Icon as DashboardSquare01Shape,
  Database01Icon as Database01Shape,
  Delete02Icon as Delete02Shape,
  DiscountTag02Icon as DiscountTag02Shape,
  Download04Icon as Download04Shape,
  FavouriteIcon as FavouriteShape,
  File02Icon as File02Shape,
  FileAddIcon as FileAddShape,
  FileSyncIcon as FileSyncShape,
  FileValidationIcon as FileValidationShape,
  FilterHorizontalIcon as FilterHorizontalShape,
  FloppyDiskIcon as FloppyDiskShape,
  Globe02Icon as Globe02Shape,
  GridViewIcon as GridViewShape,
  HandPrayerIcon as HandPrayerShape,
  HelpCircleIcon as HelpCircleShape,
  Home03Icon as Home03Shape,
  Image01Icon as Image01Shape,
  InboxIcon as InboxShape,
  InformationCircleIcon as InformationCircleShape,
  Key01Icon as Key01Shape,
  Layers01Icon as Layers01Shape,
  LicenseIcon as LicenseShape,
  LinkSquare02Icon as LinkSquare02Shape,
  Loading03Icon as Loading03Shape,
  Location01Icon as Location01Shape,
  Login03Icon as Login03Shape,
  Logout03Icon as Logout03Shape,
  Mail01Icon as Mail01Shape,
  Megaphone01Icon as Megaphone01Shape,
  Menu01Icon as Menu01Shape,
  Message01Icon as Message01Shape,
  MessageAdd01Icon as MessageAdd01Shape,
  Mic01Icon as Mic01Shape,
  MinusSignIcon as MinusSignShape,
  Moon02Icon as Moon02Shape,
  Notification01Icon as Notification01Shape,
  Notification02Icon as Notification02Shape,
  NotificationOff02Icon as NotificationOff02Shape,
  NotificationSquareIcon as NotificationSquareShape,
  PauseIcon as PauseShape,
  PencilEdit02Icon as PencilEdit02Shape,
  PinIcon as PinShape,
  PlayIcon as PlayShape,
  PlusSignIcon as PlusSignShape,
  PrinterIcon as PrinterShape,
  RefreshIcon as RefreshShape,
  Rocket01Icon as Rocket01Shape,
  RotateLeft01Icon as RotateLeft01Shape,
  RotateRight01Icon as RotateRight01Shape,
  Search01Icon as Search01Shape,
  SecurityCheckIcon as SecurityCheckShape,
  SecurityWarningIcon as SecurityWarningShape,
  SentIcon as SentShape,
  ServerStack01Icon as ServerStack01Shape,
  Settings01Icon as Settings01Shape,
  Settings02Icon as Settings02Shape,
  Share08Icon as Share08Shape,
  Shield01Icon as Shield01Shape,
  SlidersHorizontalIcon as SlidersHorizontalShape,
  SmartPhone01Icon as SmartPhone01Shape,
  SparklesIcon as SparklesShape,
  SquareIcon as SquareShape,
  SquareLock02Icon as SquareLock02Shape,
  SquareUnlock02Icon as SquareUnlock02Shape,
  Tag01Icon as Tag01Shape,
  StarIcon as StarShape,
  StopCircleIcon as StopCircleShape,
  Sun03Icon as Sun03Shape,
  TestTube01Icon as TestTube01Shape,
  Tick02Icon as Tick02Shape,
  TickDouble02Icon as TickDouble02Shape,
  Ticket02Icon as Ticket02Shape,
  Upload04Icon as Upload04Shape,
  UserAdd01Icon as UserAdd01Shape,
  UserCheck01Icon as UserCheck01Shape,
  UserGroupIcon as UserGroupShape,
  UserMinus01Icon as UserMinus01Shape,
  ViewIcon as ViewShape,
  ViewOffSlashIcon as ViewOffSlashShape,
  Wallet01Icon as Wallet01Shape,
  WebhookIcon as WebhookShape,
  WhatsappIcon as WhatsappShape,
  WorkHistoryIcon as WorkHistoryShape,
  Xls02Icon as Xls02Shape,
  ZapIcon as ZapShape,
} from '@hugeicons/core-free-icons';
import { createElement, type ComponentType, type SVGProps } from 'react';

type IconShape = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number | string;
}
export type Icon = ComponentType<IconProps>;

/** One look for every icon of the app: Hugeicons (free set, MIT), thin rounded lines in the text colour. */
function makeIcon(name: string, shape: IconShape): Icon {
  function SvgIcon({ size = 24, strokeWidth = 1.6, className, ...props }: IconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className ? `yb-ic ${className}` : 'yb-ic'}
        data-ic={name}
        {...props}
      >
        {/* The group and its lines move on hover (styles/icon-motion.css). `pathLength` lets a line draw itself. */}
        <g>
          {/* The width of the whole icon wins over the one that each line brings. */}
          {shape.map(([tag, { key, ...attributes }]) =>
            createElement(tag, { ...attributes, strokeWidth: undefined, pathLength: 1, key }),
          )}
        </g>
      </svg>
    );
  }
  SvgIcon.displayName = name;
  return SvgIcon;
}

export const Activity = makeIcon('Activity', Activity01Shape as IconShape);
export const AlertTriangle = makeIcon('AlertTriangle', Alert02Shape as IconShape);
export const Archive = makeIcon('Archive', Archive01Shape as IconShape);
export const ArrowLeft = makeIcon('ArrowLeft', ArrowLeft02Shape as IconShape);
export const ArrowRight = makeIcon('ArrowRight', ArrowRight02Shape as IconShape);
export const ArrowRightCircle = makeIcon('ArrowRightCircle', CircleArrowRight02Shape as IconShape);
export const ArrowUp = makeIcon('ArrowUp', ArrowUp02Shape as IconShape);
export const ArrowUpRight = makeIcon('ArrowUpRight', ArrowUpRight01Shape as IconShape);
export const BadgeCheck = makeIcon('BadgeCheck', CheckmarkBadge01Shape as IconShape);
export const Banknote = makeIcon('Banknote', Cash01Shape as IconShape);
export const BarChart3 = makeIcon('BarChart3', Analytics01Shape as IconShape);
export const Bell = makeIcon('Bell', Notification02Shape as IconShape);
export const BellOff = makeIcon('BellOff', NotificationOff02Shape as IconShape);
export const BellPlus = makeIcon('BellPlus', NotificationSquareShape as IconShape);
export const BellRing = makeIcon('BellRing', Notification01Shape as IconShape);
export const BookOpen = makeIcon('BookOpen', BookOpen01Shape as IconShape);
export const Bookmark = makeIcon('Bookmark', Bookmark02Shape as IconShape);
export const Bot = makeIcon('Bot', ChatBotShape as IconShape);
export const BotChat = makeIcon('BotChat', BubbleChatSparkShape as IconShape);
export const Briefcase = makeIcon('Briefcase', Briefcase01Shape as IconShape);
export const BriefcaseBusiness = makeIcon('BriefcaseBusiness', Briefcase02Shape as IconShape);
export const Building2 = makeIcon('Building2', Building03Shape as IconShape);
export const Calculator = makeIcon('Calculator', CalculatorShape as IconShape);
export const CalendarDays = makeIcon('CalendarDays', Calendar03Shape as IconShape);
export const Check = makeIcon('Check', Tick02Shape as IconShape);
export const CheckCheck = makeIcon('CheckCheck', TickDouble02Shape as IconShape);
export const CheckCircle2 = makeIcon('CheckCircle2', CheckmarkCircle02Shape as IconShape);
export const ChevronDown = makeIcon('ChevronDown', ArrowDown01Shape as IconShape);
export const ChevronLeft = makeIcon('ChevronLeft', ArrowLeft01Shape as IconShape);
export const ChevronRight = makeIcon('ChevronRight', ArrowRight01Shape as IconShape);
export const CircleCheck = makeIcon('CircleCheck', CheckmarkCircle02Shape as IconShape);
export const Clock = makeIcon('Clock', Clock01Shape as IconShape);
export const CloudUpload = makeIcon('CloudUpload', CloudUploadShape as IconShape);
export const Coins = makeIcon('Coins', Coins01Shape as IconShape);
export const Compass = makeIcon('Compass', CompassShape as IconShape);
export const Contract = makeIcon('Contract', ContractsShape as IconShape);
export const Copy = makeIcon('Copy', Copy01Shape as IconShape);
export const CreditCard = makeIcon('CreditCard', CreditCardShape as IconShape);
export const Crown = makeIcon('Crown', CrownShape as IconShape);
export const Database = makeIcon('Database', Database01Shape as IconShape);
export const Download = makeIcon('Download', Download04Shape as IconShape);
export const ExternalLink = makeIcon('ExternalLink', LinkSquare02Shape as IconShape);
export const Eye = makeIcon('Eye', ViewShape as IconShape);
export const EyeOff = makeIcon('EyeOff', ViewOffSlashShape as IconShape);
export const FileCheck = makeIcon('FileCheck', FileValidationShape as IconShape);
export const FileClock = makeIcon('FileClock', FileSyncShape as IconShape);
export const FilePlus2 = makeIcon('FilePlus2', FileAddShape as IconShape);
export const FileSigned = makeIcon('FileSigned', Agreement01Shape as IconShape);
export const FileSpreadsheet = makeIcon('FileSpreadsheet', Xls02Shape as IconShape);
export const FileText = makeIcon('FileText', File02Shape as IconShape);
export const FlaskConical = makeIcon('FlaskConical', TestTube01Shape as IconShape);
export const FolderKanban = makeIcon('FolderKanban', Building06Shape as IconShape);
export const Globe = makeIcon('Globe', Globe02Shape as IconShape);
export const Hand = makeIcon('Hand', HandPrayerShape as IconShape);
export const Handshake = makeIcon('Handshake', Agreement02Shape as IconShape);
export const Headset = makeIcon('Headset', CustomerSupportShape as IconShape);
export const Heart = makeIcon('Heart', FavouriteShape as IconShape);
export const HelpCircle = makeIcon('HelpCircle', HelpCircleShape as IconShape);
export const History = makeIcon('History', WorkHistoryShape as IconShape);
export const House = makeIcon('House', Home03Shape as IconShape);
export const Image = makeIcon('Image', Image01Shape as IconShape);
export const Inbox = makeIcon('Inbox', InboxShape as IconShape);
export const Info = makeIcon('Info', InformationCircleShape as IconShape);
export const KeyRound = makeIcon('KeyRound', Key01Shape as IconShape);
export const Layers = makeIcon('Layers', Layers01Shape as IconShape);
export const LayoutDashboard = makeIcon('LayoutDashboard', DashboardSquare01Shape as IconShape);
export const LayoutGrid = makeIcon('LayoutGrid', GridViewShape as IconShape);
export const ListChecks = makeIcon('ListChecks', CheckListShape as IconShape);
export const ListFilter = makeIcon('ListFilter', FilterHorizontalShape as IconShape);
export const Loader2 = makeIcon('Loader2', Loading03Shape as IconShape);
export const Lock = makeIcon('Lock', SquareLock02Shape as IconShape);
export const LogIn = makeIcon('LogIn', Login03Shape as IconShape);
export const LogOut = makeIcon('LogOut', Logout03Shape as IconShape);
export const Mail = makeIcon('Mail', Mail01Shape as IconShape);
export const MapPin = makeIcon('MapPin', Location01Shape as IconShape);
export const Megaphone = makeIcon('Megaphone', Megaphone01Shape as IconShape);
export const Menu = makeIcon('Menu', Menu01Shape as IconShape);
export const MessageCircle = makeIcon('MessageCircle', BubbleChatShape as IconShape);
export const MessageSquare = makeIcon('MessageSquare', Message01Shape as IconShape);
export const MessageSquarePlus = makeIcon('MessageSquarePlus', MessageAdd01Shape as IconShape);
export const Mic = makeIcon('Mic', Mic01Shape as IconShape);
export const Minus = makeIcon('Minus', MinusSignShape as IconShape);
export const Monitor = makeIcon('Monitor', ComputerShape as IconShape);
export const Moon = makeIcon('Moon', Moon02Shape as IconShape);
export const Paperclip = makeIcon('Paperclip', Attachment01Shape as IconShape);
export const Pause = makeIcon('Pause', PauseShape as IconShape);
export const Pencil = makeIcon('Pencil', PencilEdit02Shape as IconShape);
export const Percent = makeIcon('Percent', DiscountTag02Shape as IconShape);
export const Phone = makeIcon('Phone', Call02Shape as IconShape);
export const Pin = makeIcon('Pin', PinShape as IconShape);
export const Play = makeIcon('Play', PlayShape as IconShape);
export const Plus = makeIcon('Plus', PlusSignShape as IconShape);
export const Printer = makeIcon('Printer', PrinterShape as IconShape);
export const RefreshCw = makeIcon('RefreshCw', RefreshShape as IconShape);
export const Rocket = makeIcon('Rocket', Rocket01Shape as IconShape);
export const RotateCcw = makeIcon('RotateCcw', RotateLeft01Shape as IconShape);
export const RotateCw = makeIcon('RotateCw', RotateRight01Shape as IconShape);
export const Save = makeIcon('Save', FloppyDiskShape as IconShape);
export const Scale = makeIcon('Scale', BalanceScaleShape as IconShape);
export const ScrollText = makeIcon('ScrollText', LicenseShape as IconShape);
export const Search = makeIcon('Search', Search01Shape as IconShape);
export const Send = makeIcon('Send', SentShape as IconShape);
export const SendHorizontal = makeIcon('SendHorizontal', SentShape as IconShape);
export const Server = makeIcon('Server', ServerStack01Shape as IconShape);
export const Settings = makeIcon('Settings', Settings01Shape as IconShape);
export const Settings2 = makeIcon('Settings2', Settings02Shape as IconShape);
export const Share2 = makeIcon('Share2', Share08Shape as IconShape);
export const Shield = makeIcon('Shield', Shield01Shape as IconShape);
export const ShieldAlert = makeIcon('ShieldAlert', SecurityWarningShape as IconShape);
export const ShieldCheck = makeIcon('ShieldCheck', SecurityCheckShape as IconShape);
export const SlidersHorizontal = makeIcon('SlidersHorizontal', SlidersHorizontalShape as IconShape);
export const Smartphone = makeIcon('Smartphone', SmartPhone01Shape as IconShape);
export const Sparkles = makeIcon('Sparkles', SparklesShape as IconShape);
export const Square = makeIcon('Square', SquareShape as IconShape);
export const Star = makeIcon('Star', StarShape as IconShape);
export const StopCircle = makeIcon('StopCircle', StopCircleShape as IconShape);
export const Sun = makeIcon('Sun', Sun03Shape as IconShape);
export const Tag = makeIcon('Tag', Tag01Shape as IconShape);
export const Ticket = makeIcon('Ticket', Ticket02Shape as IconShape);
export const Trash2 = makeIcon('Trash2', Delete02Shape as IconShape);
export const TrendingUp = makeIcon('TrendingUp', ChartUpShape as IconShape);
export const TriangleAlert = makeIcon('TriangleAlert', Alert02Shape as IconShape);
export const Unlock = makeIcon('Unlock', SquareUnlock02Shape as IconShape);
export const Upload = makeIcon('Upload', Upload04Shape as IconShape);
export const UploadCloud = makeIcon('UploadCloud', CloudUploadShape as IconShape);
export const UserCheck = makeIcon('UserCheck', UserCheck01Shape as IconShape);
export const UserMinus = makeIcon('UserMinus', UserMinus01Shape as IconShape);
export const UserPlus = makeIcon('UserPlus', UserAdd01Shape as IconShape);
export const Users = makeIcon('Users', UserGroupShape as IconShape);
export const Wallet = makeIcon('Wallet', Wallet01Shape as IconShape);
export const Webhook = makeIcon('Webhook', WebhookShape as IconShape);
export const WhatsApp = makeIcon('WhatsApp', WhatsappShape as IconShape);
export const X = makeIcon('X', Cancel01Shape as IconShape);
export const XCircle = makeIcon('XCircle', CancelCircleShape as IconShape);
export const Zap = makeIcon('Zap', ZapShape as IconShape);
