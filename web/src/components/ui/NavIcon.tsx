import {
  ArrowDown, ArrowRight, ArrowUpRight, Bell, BookOpen, CalendarBlank,
  CaretDown, CaretLeft, CaretRight, ChartBar, ChartLineUp, Check,
  CheckCircle, Clock, CreditCard, GearSix, Globe, Headset, InstagramLogo,
  Layout, List, MagnifyingGlass, Megaphone, Plugs, Plus, Robot,
  Moon, ShieldCheck, SlidersHorizontal, Sparkle, SquaresFour, Sun, Target,
  Tray, UploadSimple, Users, WarningCircle, WhatsappLogo, X,
  ChatCircle,
  type Icon,
} from "@phosphor-icons/react";

const icons: Record<string, Icon> = {
  home: SquaresFour, agents: Robot, chat: Tray, book: BookOpen,
  users: Users, chart: ChartBar, plug: Plugs, channels: SlidersHorizontal,
  card: CreditCard, gear: GearSix, menu: List, bell: Bell,
  search: MagnifyingGlass, collapse: CaretLeft, expand: CaretRight,
  spark: Sparkle, check: Check, close: X, down: CaretDown,
  arrow: ArrowRight, "arrow-up": ArrowUpRight, "arrow-down": ArrowDown,
  calendar: CalendarBlank, clock: Clock, reception: Headset, sales: Target,
  marketing: Megaphone, globe: Globe, upload: UploadSimple, "chat-circle": ChatCircle, whatsapp: WhatsappLogo,
  instagram: InstagramLogo, shield: ShieldCheck, warning: WarningCircle,
  "check-circle": CheckCircle, plus: Plus, trend: ChartLineUp, layout: Layout,
  sun: Sun, moon: Moon,
};

export function NavIcon({ name, size = 19 }: { name: string; size?: number }) {
  const IconComponent = icons[name] ?? SquaresFour;
  return <IconComponent size={size} weight="regular" aria-hidden="true" />;
}
