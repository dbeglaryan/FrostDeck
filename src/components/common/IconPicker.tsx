// ---------------------------------------------------------------------------
// FrostDeck  -  Lucide Icon Browser / Picker
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Input,
  ScrollArea,
} from '@/components/ui'
import { cn } from '@/lib/utils'
import {
  Box, Zap, Globe, FolderOpen, FileText, Terminal, Play, Workflow,
  Clock, Cpu, Cloud, StickyNote, Timer, Link2, Webhook, Code2,
  Layers, Minus, ListChecks, Home, Star, Settings, Search, Bell,
  Mail, Calendar, Music, Image, Video, Download, Upload, Trash2,
  Edit3, Copy, Share2, Lock, Unlock, Eye, EyeOff, Heart, Bookmark,
  Archive, Shield, AlertTriangle, CheckCircle, XCircle, Info,
  ChevronRight, ChevronDown, Plus, LayoutGrid,
  Monitor, Smartphone, Tablet, Wifi, Bluetooth, Battery, Volume2,
  Sun, Moon, Palette, Rocket, Send, MessageSquare, Users, User,
  Database, Server, HardDrive, Printer, Camera, Mic, Headphones,
  Map, Navigation, Compass, Flag, Tag, Hash, AtSign, Paperclip,
  Scissors, Wand2, Sparkles, Flame, Snowflake, Umbrella, Lightbulb,
  Key,
  // Additional icons for better coverage
  Activity, Airplay, AlarmClock, AlertCircle, AlignCenter, AlignJustify,
  AlignLeft, AlignRight, Anchor, Aperture, ArrowDown, ArrowLeft,
  ArrowRight, ArrowUp, ArrowUpRight, ArrowDownRight,
  Award, BarChart, BarChart2, BatteryCharging,
  Bold, Book, BookOpen, Briefcase, Bug, Building,
  Cake, CalendarDays, Check, ChevronLeft, ChevronUp,
  Chrome, Circle, Clipboard, CloudOff, Code,
  Coffee, Cog, Columns, Command, Contact, Contrast,
  CreditCard, Crop, Crown, Dice1,
  Disc, DollarSign, Dribbble, Droplet,
  ExternalLink, Facebook, FastForward, Feather,
  File, FileCode, FilePlus, FileSearch, FileMinus,
  Filter, Fingerprint, FolderPlus, FolderMinus,
  Framer, Frown, Gamepad2, Gauge, Gift,
  Github, Gitlab, Glasses, Globe2, GraduationCap,
  Grip, GripVertical, Hammer, HandMetal,
  HardHat, Hexagon, History, HelpCircle,
  Inbox, Instagram, Italic, Joystick,
  Keyboard, Laptop, Laugh, LayoutDashboard,
  LayoutList, LifeBuoy, Link, Linkedin,
  List, ListOrdered, Loader, LogIn, LogOut,
  Maximize, Maximize2, Megaphone, Menu, MessageCircle,
  Minimize, Minimize2, MonitorSmartphone, MoreHorizontal, MoreVertical,
  Mountain, MousePointer, Move,
  Network, Newspaper,
  Octagon, Package, PaintBucket, Pause,
  Pen, PenTool, Percent, Phone, PieChart, Pin,
  Pipette, Plane, PlayCircle, Plug, PlusCircle,
  Podcast, Power, QrCode, Quote,
  Radio, RefreshCw, Repeat, Reply,
  Rewind, RotateCcw, RotateCw, Ruler,
  Save, Scale, Scan, School, ScreenShare,
  ScrollText, SearchCode, Shapes, Share,
  ShieldCheck, ShoppingBag, ShoppingCart, Shrub,
  Shuffle, Signal, Skull, Slack,
  Sliders, Smile, SortAsc,
  Speaker, Split, Square, SquareStack,
  Stamp, StepForward, Stethoscope, Store,
  Strikethrough, Subtitles, SunMedium,
  Swords, Table, Target,
  Tent, TestTube, Thermometer,
  ThumbsDown, ThumbsUp, Ticket, TimerReset,
  ToggleLeft, ToggleRight, Tornado, Touchpad,
  TrendingDown, TrendingUp, Trophy, Truck,
  Tv, Twitter, Type, Underline, Undo,
  Unlink, UserCheck, UserMinus, UserPlus,
  Verified, Vibrate, VideoOff, Voicemail,
  Wallet, Watch, WifiOff, Wind, Wrench,
  XOctagon, Youtube, ZapOff, ZoomIn, ZoomOut,
  type LucideIcon,
} from 'lucide-react'

// ---------------------------------------------------------------------------
// Curated icon catalog organized by category
// ---------------------------------------------------------------------------

interface IconEntry {
  name: string
  component: LucideIcon
  category: string
}

const ICON_CATALOG: IconEntry[] = [
  // General
  { name: 'Home', component: Home, category: 'General' },
  { name: 'Star', component: Star, category: 'General' },
  { name: 'Heart', component: Heart, category: 'General' },
  { name: 'Bookmark', component: Bookmark, category: 'General' },
  { name: 'Settings', component: Settings, category: 'General' },
  { name: 'Search', component: Search, category: 'General' },
  { name: 'Bell', component: Bell, category: 'General' },
  { name: 'Info', component: Info, category: 'General' },
  { name: 'HelpCircle', component: HelpCircle, category: 'General' },
  { name: 'AlertTriangle', component: AlertTriangle, category: 'General' },
  { name: 'AlertCircle', component: AlertCircle, category: 'General' },
  { name: 'CheckCircle', component: CheckCircle, category: 'General' },
  { name: 'XCircle', component: XCircle, category: 'General' },
  { name: 'Check', component: Check, category: 'General' },
  { name: 'Plus', component: Plus, category: 'General' },
  { name: 'Minus', component: Minus, category: 'General' },
  { name: 'Zap', component: Zap, category: 'General' },
  { name: 'ZapOff', component: ZapOff, category: 'General' },
  { name: 'Sparkles', component: Sparkles, category: 'General' },
  { name: 'Flame', component: Flame, category: 'General' },
  { name: 'Lightbulb', component: Lightbulb, category: 'General' },
  { name: 'Eye', component: Eye, category: 'General' },
  { name: 'EyeOff', component: EyeOff, category: 'General' },
  { name: 'Lock', component: Lock, category: 'General' },
  { name: 'Unlock', component: Unlock, category: 'General' },
  { name: 'Key', component: Key, category: 'General' },
  { name: 'Shield', component: Shield, category: 'General' },
  { name: 'ShieldCheck', component: ShieldCheck, category: 'General' },
  { name: 'Fingerprint', component: Fingerprint, category: 'General' },
  { name: 'Crown', component: Crown, category: 'General' },
  { name: 'Award', component: Award, category: 'General' },
  { name: 'Trophy', component: Trophy, category: 'General' },
  { name: 'Gift', component: Gift, category: 'General' },
  { name: 'Rocket', component: Rocket, category: 'General' },
  { name: 'Flag', component: Flag, category: 'General' },
  { name: 'Tag', component: Tag, category: 'General' },
  { name: 'Hash', component: Hash, category: 'General' },
  { name: 'AtSign', component: AtSign, category: 'General' },
  { name: 'Pin', component: Pin, category: 'General' },
  { name: 'Verified', component: Verified, category: 'General' },
  { name: 'Stamp', component: Stamp, category: 'General' },
  { name: 'Activity', component: Activity, category: 'General' },
  { name: 'Gauge', component: Gauge, category: 'General' },
  { name: 'Target', component: Target, category: 'General' },
  { name: 'Compass', component: Compass, category: 'General' },

  // Arrows & Navigation
  { name: 'ArrowUp', component: ArrowUp, category: 'Arrows' },
  { name: 'ArrowDown', component: ArrowDown, category: 'Arrows' },
  { name: 'ArrowLeft', component: ArrowLeft, category: 'Arrows' },
  { name: 'ArrowRight', component: ArrowRight, category: 'Arrows' },
  { name: 'ArrowUpRight', component: ArrowUpRight, category: 'Arrows' },
  { name: 'ArrowDownRight', component: ArrowDownRight, category: 'Arrows' },
  { name: 'ChevronUp', component: ChevronUp, category: 'Arrows' },
  { name: 'ChevronDown', component: ChevronDown, category: 'Arrows' },
  { name: 'ChevronLeft', component: ChevronLeft, category: 'Arrows' },
  { name: 'ChevronRight', component: ChevronRight, category: 'Arrows' },
  { name: 'RefreshCw', component: RefreshCw, category: 'Arrows' },
  { name: 'RotateCw', component: RotateCw, category: 'Arrows' },
  { name: 'RotateCcw', component: RotateCcw, category: 'Arrows' },
  { name: 'Repeat', component: Repeat, category: 'Arrows' },
  { name: 'Shuffle', component: Shuffle, category: 'Arrows' },
  { name: 'Move', component: Move, category: 'Arrows' },
  { name: 'ExternalLink', component: ExternalLink, category: 'Arrows' },
  { name: 'Navigation', component: Navigation, category: 'Arrows' },
  { name: 'Undo', component: Undo, category: 'Arrows' },
  { name: 'LogIn', component: LogIn, category: 'Arrows' },
  { name: 'LogOut', component: LogOut, category: 'Arrows' },
  { name: 'Download', component: Download, category: 'Arrows' },
  { name: 'Upload', component: Upload, category: 'Arrows' },
  { name: 'TrendingUp', component: TrendingUp, category: 'Arrows' },
  { name: 'TrendingDown', component: TrendingDown, category: 'Arrows' },
  { name: 'SortAsc', component: SortAsc, category: 'Arrows' },

  // Communication
  { name: 'Mail', component: Mail, category: 'Communication' },
  { name: 'Inbox', component: Inbox, category: 'Communication' },
  { name: 'Send', component: Send, category: 'Communication' },
  { name: 'MessageSquare', component: MessageSquare, category: 'Communication' },
  { name: 'MessageCircle', component: MessageCircle, category: 'Communication' },
  { name: 'Phone', component: Phone, category: 'Communication' },
  { name: 'Voicemail', component: Voicemail, category: 'Communication' },
  { name: 'Contact', component: Contact, category: 'Communication' },
  { name: 'Users', component: Users, category: 'Communication' },
  { name: 'User', component: User, category: 'Communication' },
  { name: 'UserPlus', component: UserPlus, category: 'Communication' },
  { name: 'UserMinus', component: UserMinus, category: 'Communication' },
  { name: 'UserCheck', component: UserCheck, category: 'Communication' },
  { name: 'Share2', component: Share2, category: 'Communication' },
  { name: 'Share', component: Share, category: 'Communication' },
  { name: 'Reply', component: Reply, category: 'Communication' },
  { name: 'Megaphone', component: Megaphone, category: 'Communication' },
  { name: 'Radio', component: Radio, category: 'Communication' },
  { name: 'Podcast', component: Podcast, category: 'Communication' },
  { name: 'Slack', component: Slack, category: 'Communication' },

  // Development
  { name: 'Terminal', component: Terminal, category: 'Development' },
  { name: 'Code2', component: Code2, category: 'Development' },
  { name: 'Code', component: Code, category: 'Development' },
  { name: 'FileCode', component: FileCode, category: 'Development' },
  { name: 'SearchCode', component: SearchCode, category: 'Development' },
  { name: 'Bug', component: Bug, category: 'Development' },
  { name: 'Github', component: Github, category: 'Development' },
  { name: 'Gitlab', component: Gitlab, category: 'Development' },
  { name: 'Database', component: Database, category: 'Development' },
  { name: 'Server', component: Server, category: 'Development' },
  { name: 'HardDrive', component: HardDrive, category: 'Development' },
  { name: 'Network', component: Network, category: 'Development' },
  { name: 'Webhook', component: Webhook, category: 'Development' },
  { name: 'Link2', component: Link2, category: 'Development' },
  { name: 'Link', component: Link, category: 'Development' },
  { name: 'Unlink', component: Unlink, category: 'Development' },
  { name: 'Plug', component: Plug, category: 'Development' },
  { name: 'Cpu', component: Cpu, category: 'Development' },
  { name: 'Command', component: Command, category: 'Development' },
  { name: 'Keyboard', component: Keyboard, category: 'Development' },
  { name: 'QrCode', component: QrCode, category: 'Development' },
  { name: 'Scan', component: Scan, category: 'Development' },
  { name: 'TestTube', component: TestTube, category: 'Development' },
  { name: 'Wrench', component: Wrench, category: 'Development' },
  { name: 'Hammer', component: Hammer, category: 'Development' },
  { name: 'Workflow', component: Workflow, category: 'Development' },

  // Files & Documents
  { name: 'FileText', component: FileText, category: 'Files' },
  { name: 'File', component: File, category: 'Files' },
  { name: 'FilePlus', component: FilePlus, category: 'Files' },
  { name: 'FileMinus', component: FileMinus, category: 'Files' },
  { name: 'FileSearch', component: FileSearch, category: 'Files' },
  { name: 'FolderOpen', component: FolderOpen, category: 'Files' },
  { name: 'FolderPlus', component: FolderPlus, category: 'Files' },
  { name: 'FolderMinus', component: FolderMinus, category: 'Files' },
  { name: 'Archive', component: Archive, category: 'Files' },
  { name: 'Clipboard', component: Clipboard, category: 'Files' },
  { name: 'Copy', component: Copy, category: 'Files' },
  { name: 'Scissors', component: Scissors, category: 'Files' },
  { name: 'Paperclip', component: Paperclip, category: 'Files' },
  { name: 'Book', component: Book, category: 'Files' },
  { name: 'BookOpen', component: BookOpen, category: 'Files' },
  { name: 'Newspaper', component: Newspaper, category: 'Files' },
  { name: 'ScrollText', component: ScrollText, category: 'Files' },
  { name: 'Save', component: Save, category: 'Files' },
  { name: 'Trash2', component: Trash2, category: 'Files' },
  { name: 'Package', component: Package, category: 'Files' },
  { name: 'Briefcase', component: Briefcase, category: 'Files' },

  // Media & Content
  { name: 'Image', component: Image, category: 'Media' },
  { name: 'Camera', component: Camera, category: 'Media' },
  { name: 'Video', component: Video, category: 'Media' },
  { name: 'VideoOff', component: VideoOff, category: 'Media' },
  { name: 'Music', component: Music, category: 'Media' },
  { name: 'Mic', component: Mic, category: 'Media' },
  { name: 'Headphones', component: Headphones, category: 'Media' },
  { name: 'Volume2', component: Volume2, category: 'Media' },
  { name: 'Speaker', component: Speaker, category: 'Media' },
  { name: 'Play', component: Play, category: 'Media' },
  { name: 'PlayCircle', component: PlayCircle, category: 'Media' },
  { name: 'Pause', component: Pause, category: 'Media' },
  { name: 'FastForward', component: FastForward, category: 'Media' },
  { name: 'Rewind', component: Rewind, category: 'Media' },
  { name: 'StepForward', component: StepForward, category: 'Media' },
  { name: 'Disc', component: Disc, category: 'Media' },
  { name: 'Tv', component: Tv, category: 'Media' },
  { name: 'ScreenShare', component: ScreenShare, category: 'Media' },
  { name: 'Airplay', component: Airplay, category: 'Media' },

  // Layout & UI
  { name: 'LayoutGrid', component: LayoutGrid, category: 'Layout' },
  { name: 'LayoutDashboard', component: LayoutDashboard, category: 'Layout' },
  { name: 'LayoutList', component: LayoutList, category: 'Layout' },
  { name: 'List', component: List, category: 'Layout' },
  { name: 'ListOrdered', component: ListOrdered, category: 'Layout' },
  { name: 'ListChecks', component: ListChecks, category: 'Layout' },
  { name: 'Layers', component: Layers, category: 'Layout' },
  { name: 'Columns', component: Columns, category: 'Layout' },
  { name: 'Table', component: Table, category: 'Layout' },
  { name: 'Grip', component: Grip, category: 'Layout' },
  { name: 'GripVertical', component: GripVertical, category: 'Layout' },
  { name: 'Menu', component: Menu, category: 'Layout' },
  { name: 'MoreHorizontal', component: MoreHorizontal, category: 'Layout' },
  { name: 'MoreVertical', component: MoreVertical, category: 'Layout' },
  { name: 'Maximize', component: Maximize, category: 'Layout' },
  { name: 'Maximize2', component: Maximize2, category: 'Layout' },
  { name: 'Minimize', component: Minimize, category: 'Layout' },
  { name: 'Minimize2', component: Minimize2, category: 'Layout' },
  { name: 'Square', component: Square, category: 'Layout' },
  { name: 'Circle', component: Circle, category: 'Layout' },
  { name: 'Hexagon', component: Hexagon, category: 'Layout' },
  { name: 'Octagon', component: Octagon, category: 'Layout' },
  { name: 'Sliders', component: Sliders, category: 'Layout' },
  { name: 'ToggleLeft', component: ToggleLeft, category: 'Layout' },
  { name: 'ToggleRight', component: ToggleRight, category: 'Layout' },
  { name: 'Filter', component: Filter, category: 'Layout' },
  { name: 'Shapes', component: Shapes, category: 'Layout' },

  // Devices & Hardware
  { name: 'Monitor', component: Monitor, category: 'Devices' },
  { name: 'MonitorSmartphone', component: MonitorSmartphone, category: 'Devices' },
  { name: 'Laptop', component: Laptop, category: 'Devices' },
  { name: 'Smartphone', component: Smartphone, category: 'Devices' },
  { name: 'Tablet', component: Tablet, category: 'Devices' },
  { name: 'Printer', component: Printer, category: 'Devices' },
  { name: 'Wifi', component: Wifi, category: 'Devices' },
  { name: 'WifiOff', component: WifiOff, category: 'Devices' },
  { name: 'Bluetooth', component: Bluetooth, category: 'Devices' },
  { name: 'Battery', component: Battery, category: 'Devices' },
  { name: 'BatteryCharging', component: BatteryCharging, category: 'Devices' },
  { name: 'Power', component: Power, category: 'Devices' },
  { name: 'MousePointer', component: MousePointer, category: 'Devices' },
  { name: 'Touchpad', component: Touchpad, category: 'Devices' },
  { name: 'Signal', component: Signal, category: 'Devices' },
  { name: 'Vibrate', component: Vibrate, category: 'Devices' },
  { name: 'Watch', component: Watch, category: 'Devices' },
  { name: 'Gamepad2', component: Gamepad2, category: 'Devices' },
  { name: 'Joystick', component: Joystick, category: 'Devices' },

  // Time & Calendar
  { name: 'Clock', component: Clock, category: 'Time' },
  { name: 'Timer', component: Timer, category: 'Time' },
  { name: 'TimerReset', component: TimerReset, category: 'Time' },
  { name: 'AlarmClock', component: AlarmClock, category: 'Time' },
  { name: 'Calendar', component: Calendar, category: 'Time' },
  { name: 'CalendarDays', component: CalendarDays, category: 'Time' },
  { name: 'History', component: History, category: 'Time' },
  { name: 'Loader', component: Loader, category: 'Time' },

  // Text & Editing
  { name: 'Edit3', component: Edit3, category: 'Text' },
  { name: 'Pen', component: Pen, category: 'Text' },
  { name: 'PenTool', component: PenTool, category: 'Text' },
  { name: 'Type', component: Type, category: 'Text' },
  { name: 'Bold', component: Bold, category: 'Text' },
  { name: 'Italic', component: Italic, category: 'Text' },
  { name: 'Underline', component: Underline, category: 'Text' },
  { name: 'Strikethrough', component: Strikethrough, category: 'Text' },
  { name: 'AlignLeft', component: AlignLeft, category: 'Text' },
  { name: 'AlignCenter', component: AlignCenter, category: 'Text' },
  { name: 'AlignRight', component: AlignRight, category: 'Text' },
  { name: 'AlignJustify', component: AlignJustify, category: 'Text' },
  { name: 'Quote', component: Quote, category: 'Text' },
  { name: 'Subtitles', component: Subtitles, category: 'Text' },
  { name: 'Wand2', component: Wand2, category: 'Text' },
  { name: 'StickyNote', component: StickyNote, category: 'Text' },

  // Charts & Data
  { name: 'BarChart', component: BarChart, category: 'Charts' },
  { name: 'BarChart2', component: BarChart2, category: 'Charts' },
  { name: 'PieChart', component: PieChart, category: 'Charts' },
  { name: 'Percent', component: Percent, category: 'Charts' },
  { name: 'DollarSign', component: DollarSign, category: 'Charts' },
  { name: 'CreditCard', component: CreditCard, category: 'Charts' },
  { name: 'Wallet', component: Wallet, category: 'Charts' },
  { name: 'Scale', component: Scale, category: 'Charts' },
  { name: 'Ruler', component: Ruler, category: 'Charts' },
  { name: 'Thermometer', component: Thermometer, category: 'Charts' },

  // Nature & Weather
  { name: 'Sun', component: Sun, category: 'Nature' },
  { name: 'SunMedium', component: SunMedium, category: 'Nature' },
  { name: 'Moon', component: Moon, category: 'Nature' },
  { name: 'Cloud', component: Cloud, category: 'Nature' },
  { name: 'CloudOff', component: CloudOff, category: 'Nature' },
  { name: 'Snowflake', component: Snowflake, category: 'Nature' },
  { name: 'Droplet', component: Droplet, category: 'Nature' },
  { name: 'Wind', component: Wind, category: 'Nature' },
  { name: 'Umbrella', component: Umbrella, category: 'Nature' },
  { name: 'Tornado', component: Tornado, category: 'Nature' },
  { name: 'Mountain', component: Mountain, category: 'Nature' },
  { name: 'Feather', component: Feather, category: 'Nature' },

  // Social & Brands
  { name: 'Globe', component: Globe, category: 'Social' },
  { name: 'Globe2', component: Globe2, category: 'Social' },
  { name: 'Chrome', component: Chrome, category: 'Social' },
  { name: 'Facebook', component: Facebook, category: 'Social' },
  { name: 'Twitter', component: Twitter, category: 'Social' },
  { name: 'Instagram', component: Instagram, category: 'Social' },
  { name: 'Linkedin', component: Linkedin, category: 'Social' },
  { name: 'Youtube', component: Youtube, category: 'Social' },
  { name: 'Dribbble', component: Dribbble, category: 'Social' },
  { name: 'Framer', component: Framer, category: 'Social' },

  // Misc
  { name: 'Box', component: Box, category: 'Misc' },
  { name: 'Palette', component: Palette, category: 'Misc' },
  { name: 'PaintBucket', component: PaintBucket, category: 'Misc' },
  { name: 'Pipette', component: Pipette, category: 'Misc' },
  { name: 'Crop', component: Crop, category: 'Misc' },
  { name: 'Contrast', component: Contrast, category: 'Misc' },
  { name: 'Glasses', component: Glasses, category: 'Misc' },
  { name: 'Map', component: Map, category: 'Misc' },
  { name: 'Plane', component: Plane, category: 'Misc' },
  { name: 'Truck', component: Truck, category: 'Misc' },
  { name: 'Anchor', component: Anchor, category: 'Misc' },
  { name: 'Building', component: Building, category: 'Misc' },
  { name: 'Store', component: Store, category: 'Misc' },
  { name: 'School', component: School, category: 'Misc' },
  { name: 'GraduationCap', component: GraduationCap, category: 'Misc' },
  { name: 'Stethoscope', component: Stethoscope, category: 'Misc' },
  { name: 'HardHat', component: HardHat, category: 'Misc' },
  { name: 'Coffee', component: Coffee, category: 'Misc' },
  { name: 'Cake', component: Cake, category: 'Misc' },
  { name: 'Smile', component: Smile, category: 'Misc' },
  { name: 'Frown', component: Frown, category: 'Misc' },
  { name: 'Laugh', component: Laugh, category: 'Misc' },
  { name: 'Skull', component: Skull, category: 'Misc' },
  { name: 'HandMetal', component: HandMetal, category: 'Misc' },
  { name: 'ThumbsUp', component: ThumbsUp, category: 'Misc' },
  { name: 'ThumbsDown', component: ThumbsDown, category: 'Misc' },
  { name: 'Ticket', component: Ticket, category: 'Misc' },
  { name: 'ShoppingCart', component: ShoppingCart, category: 'Misc' },
  { name: 'ShoppingBag', component: ShoppingBag, category: 'Misc' },
  { name: 'Aperture', component: Aperture, category: 'Misc' },
  { name: 'Dice1', component: Dice1, category: 'Misc' },
  { name: 'Swords', component: Swords, category: 'Misc' },
  { name: 'LifeBuoy', component: LifeBuoy, category: 'Misc' },
  { name: 'PlusCircle', component: PlusCircle, category: 'Misc' },
  { name: 'XOctagon', component: XOctagon, category: 'Misc' },
  { name: 'Tent', component: Tent, category: 'Misc' },
  { name: 'Shrub', component: Shrub, category: 'Misc' },
  { name: 'SquareStack', component: SquareStack, category: 'Misc' },
  { name: 'Split', component: Split, category: 'Misc' },
  { name: 'Cog', component: Cog, category: 'Misc' },
  { name: 'ZoomIn', component: ZoomIn, category: 'Misc' },
  { name: 'ZoomOut', component: ZoomOut, category: 'Misc' },
]

const CATEGORIES = ['All', ...Array.from(new Set(ICON_CATALOG.map((i) => i.category)))]

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface IconPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentIcon?: string
  onSelect: (iconName: string) => void
}

export function IconPicker({ open, onOpenChange, currentIcon, onSelect }: IconPickerProps) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState('All')

  const filteredIcons = useMemo(() => {
    let icons = ICON_CATALOG
    if (activeCategory !== 'All') {
      icons = icons.filter((i) => i.category === activeCategory)
    }
    if (search.trim()) {
      const q = search.toLowerCase()
      icons = icons.filter((i) => i.name.toLowerCase().includes(q))
    }
    return icons
  }, [search, activeCategory])

  const handleSelect = useCallback(
    (name: string) => {
      onSelect(name)
      onOpenChange(false)
    },
    [onSelect, onOpenChange]
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Browse icons</DialogTitle>
          <DialogDescription>
            Select a Lucide icon for your tile. {ICON_CATALOG.length} icons available.
          </DialogDescription>
        </DialogHeader>

        {/* Search */}
        <div className="px-1">
          <Input
            placeholder="Search icons..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full"
          />
        </div>

        {/* Category tabs */}
        <div className="flex gap-1.5 flex-wrap px-1 py-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={cn(
                'px-2.5 py-1 rounded-control text-small font-medium transition-colors',
                activeCategory === cat
                  ? 'bg-clear text-text ring-1 ring-control'
                  : 'bg-frost text-text-2 hover:bg-hover'
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Icon grid */}
        <ScrollArea className="flex-1 min-h-0">
          <div className="grid grid-cols-8 gap-1 p-1">
            {filteredIcons.map((entry) => {
              const Icon = entry.component
              const isSelected = currentIcon === entry.name
              return (
                <button
                  key={entry.name}
                  type="button"
                  title={entry.name}
                  onClick={() => handleSelect(entry.name)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 p-2 rounded-control transition-colors',
                    'hover:bg-hover',
                    isSelected &&
                      'bg-clear border border-control'
                  )}
                >
                  <Icon size={20} className="text-text" />
                  <span className="text-small text-text-3 truncate w-full text-center">
                    {entry.name}
                  </span>
                </button>
              )
            })}
          </div>
          {filteredIcons.length === 0 && (
            <div className="flex items-center justify-center py-12 text-note text-text-3">
              No icons match your search.
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
