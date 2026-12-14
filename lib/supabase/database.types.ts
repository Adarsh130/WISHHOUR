export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Relationship<
  ForeignKeyName extends string,
  Columns extends string[],
  ReferencedRelation extends string,
  ReferencedColumns extends string[],
> = {
  foreignKeyName: ForeignKeyName;
  columns: Columns;
  isOneToOne: boolean;
  referencedRelation: ReferencedRelation;
  referencedColumns: ReferencedColumns;
};

type Table<
  Row,
  Required extends keyof Row = never,
  Relationships extends object[] = [],
> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: Relationships;
};

type ModerationStatus = "pending" | "approved" | "rejected";
type BookingStatus = "held" | "expired" | "confirmed" | "cancelled";
type PaymentStatus =
  | "created"
  | "captured"
  | "refund_due"
  | "refund_pending"
  | "refunded"
  | "awaiting_payment"
  | "submitted"
  | "verified"
  | "rejected"
  | "expired";

type UserRow = {
  id: string;
  is_admin: boolean;
};

type SlotRow = {
  starts_at: string;
  is_blocked: boolean;
  blocked_by: string | null;
  blocked_at: string | null;
  block_reason: string | null;
};

type BookingRow = {
  id: string;
  buyer: string;
  starts_at: string;
  ends_at: string;
  expires_at: string;
  status: BookingStatus;
  amount: number;
  premium: boolean;
  memory: boolean;
  feature: boolean;
  is_demo: boolean;
  created_at: string;
};

type PaymentRow = {
  id: string;
  booking: string;
  booking_id: string;
  kind: "booking" | "tip";
  amount: number;
  order_id: string | null;
  provider_id: string | null;
  status: PaymentStatus;
  refund_id: string | null;
  utr: string | null;
  screenshot_path: string | null;
  submitted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
};

type PageRow = {
  id: string;
  slug: string;
  guest_slug: string;
  name: string;
  age: number | null;
  message: string;
  theme: "cute" | "romantic" | "funny" | "royal";
  music_id: string | null;
  status: ModerationStatus;
  revision: string;
  hidden: boolean;
  created_at: string;
};

type WishRow = {
  id: string;
  page: string;
  author: string;
  body: string;
  status: ModerationStatus;
  created_at: string;
};

type MediaRow = {
  id: string;
  page: string;
  wish: string | null;
  path: string;
  status: ModerationStatus;
  created_at: string;
};

type ProfileRow = {
  id: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  role: "user" | "admin";
  created_at: string;
  updated_at: string;
};

type Tables = {
  users: Table<UserRow, "id">;
  pricing: Table<{
    id: boolean;
    base: number;
    weekend: number;
    peak: number;
    peak_start: number;
    peak_end: number;
    premium: number;
    memory: number;
    feature: number;
  }>;
  slots: Table<
    SlotRow,
    "starts_at",
    [Relationship<"slots_blocked_by_fkey", ["blocked_by"], "profiles", ["id"]>]
  >;
  bookings: Table<
    BookingRow,
    "buyer" | "starts_at" | "ends_at" | "amount" | "premium" | "memory" | "feature",
    [
      Relationship<"bookings_buyer_fkey", ["buyer"], "users", ["id"]>,
      Relationship<
        "bookings_starts_at_fkey",
        ["starts_at"],
        "slots",
        ["starts_at"]
      >,
      Relationship<"pages_id_fkey", ["id"], "pages", ["id"]>,
    ]
  >;
  payments: Table<
    PaymentRow,
    "booking" | "kind" | "amount",
    [
      Relationship<
        "payments_booking_id_fkey",
        ["booking_id"],
        "bookings",
        ["id"]
      >,
      Relationship<
        "payments_verified_by_fkey",
        ["verified_by"],
        "profiles",
        ["id"]
      >,
    ]
  >;
  moderation_status: Table<{ status: ModerationStatus }, "status">;
  music: Table<
    { id: string; title: string; active: boolean },
    "id" | "title"
  >;
  pages: Table<
    PageRow,
    "id",
    [
      Relationship<"pages_id_fkey", ["id"], "bookings", ["id"]>,
      Relationship<"pages_music_id_fkey", ["music_id"], "music", ["id"]>,
    ]
  >;
  wishes: Table<
    WishRow,
    "page" | "author" | "body",
    [Relationship<"wishes_page_fkey", ["page"], "pages", ["id"]>]
  >;
  media: Table<
    MediaRow,
    "page" | "path",
    [
      Relationship<"media_page_fkey", ["page"], "pages", ["id"]>,
      Relationship<"media_wish_fkey", ["wish"], "wishes", ["id"]>,
    ]
  >;
  reports: Table<
    { id: string; page: string; reason: string; created_at: string },
    "page" | "reason",
    [Relationship<"reports_page_fkey", ["page"], "pages", ["id"]>]
  >;
  email_jobs: Table<
    {
      id: string;
      booking: string;
      kind: string;
      due_at: string;
      sent: boolean;
    },
    "booking" | "kind" | "due_at",
    [Relationship<"email_jobs_booking_fkey", ["booking"], "bookings", ["id"]>]
  >;
  rate_limits: Table<
    { key: string; bucket: string; hits: number },
    "key" | "bucket" | "hits"
  >;
  profiles: Table<ProfileRow, "id">;
  settings: Table<
    {
      key: string;
      value: Json;
      updated_at: string;
      updated_by: string | null;
    },
    "key" | "value"
  >;
  audit_log: Table<
    {
      id: string;
      admin_id: string;
      action: string;
      entity: string;
      entity_id: string | null;
      details: Json;
      created_at: string;
    },
    "admin_id" | "action" | "entity",
    [Relationship<"audit_log_admin_id_fkey", ["admin_id"], "profiles", ["id"]>]
  >;
};

export type Database = {
  public: {
    Tables: Tables;
    Views: Record<string, never>;
    Functions: {
      throttle: {
        Args: { p_key: string; p_max: number };
        Returns: boolean;
      };
      slot_quote: {
        Args: {
          p_start: string;
          p_minutes: number;
          p_premium: boolean;
          p_memory: boolean;
          p_feature: boolean;
        };
        Returns: number;
      };
      reserve: {
        Args: {
          p_buyer: string;
          p_start: string;
          p_minutes: number;
          p_premium: boolean;
          p_memory: boolean;
          p_feature: boolean;
          p_expected: number;
        };
        Returns: BookingRow;
      };
      reserve_demo: {
        Args: {
          p_buyer: string;
          p_start: string;
          p_minutes: number;
          p_premium: boolean;
          p_memory: boolean;
          p_feature: boolean;
          p_expected: number;
        };
        Returns: BookingRow;
      };
      hold_slot: {
        Args: { p_buyer: string; p_start: string };
        Returns: BookingRow;
      };
      hold_demo_slot: {
        Args: { p_buyer: string; p_start: string };
        Returns: BookingRow;
      };
      complete_demo_checkout: {
        Args: { p_id: string; p_buyer: string };
        Returns: undefined;
      };
      capture: {
        Args: {
          p_order: string;
          p_id: string;
          p_amount: number;
          p_currency: string;
        };
        Returns: undefined;
      };
      cancel_booking: {
        Args: { p_id: string; p_buyer: string };
        Returns: undefined;
      };
      remove_buyer_photo: {
        Args: { p_id: string; p_buyer: string };
        Returns: string | null;
      };
      submit_contribution: {
        Args: {
          p_page: string;
          p_guest: boolean;
          p_author: string | null;
          p_body: string | null;
          p_path: string | null;
        };
        Returns: undefined;
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_read_public_page: {
        Args: { p_page: string };
        Returns: boolean;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
