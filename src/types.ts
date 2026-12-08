// -------------------------------------------------------
// Auth & Users
// -------------------------------------------------------
export type LegacyUserRole = 'admin' | 'collaborator' | 'client';
export type PlatformUserRole = 'app_admin' | 'company_admin' | 'collaborator';
export type UserRole = LegacyUserRole | PlatformUserRole;
export type CollaboratorType = 'internal' | 'client';
export type Permission =
  | 'manage_platform'
  | 'manage_company'
  | 'manage_users'
  | 'manage_clients'
  | 'manage_catalog'
  | 'manage_settings'
  | 'create_budgets'
  | 'submit_budgets'
  | 'approve_budgets'
  | 'send_budgets'
  | 'view_reports'
  | 'manage_attachments';

export interface Profile {
  access_state?:'active'|'pending'|'disabled'|'inactive';
  platform_admin?: boolean;
  managed_accounts?: boolean;
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  collaborator_type?: CollaboratorType;
  permissions?: Permission[];
  phone: string;
  avatar_url: string;
  job_title?: string;
  department?: string;
  nif?: string;
  address?: string;
  postal_code?: string;
  locality?: string;
  website?: string;
  company_id: string | null;
  organization_id?: string | null;
  active: boolean;
  created_at?: string;
}

// -------------------------------------------------------
// Companies
// -------------------------------------------------------
export interface Company {
  merged_into_id?:string|null;
  id: string;
  is_example?: boolean;
  name: string;
  logo_path?: string | null;
  tax_id?: string;
  address?: string;
  city?: string;
  country?: string;
  phone?: string;
  email?: string;
  website?: string;
  sector?: string;
  notes?: string;
  active?: boolean;
  created_by?: string;
  organization_id?: string;
  created_at: string;
}

export interface CustomerType {
  id: string;
  company_id: string;
  name: string;
  default_margin: number;
  validity_days: number;
  max_discount: number;
  preferred_channels: CommunicationChannel[];
  payment_terms: string[];
  active: boolean;
  created_at?: string;
}

// -------------------------------------------------------
// Catalog
// -------------------------------------------------------
export interface CatalogItem {
  price_review_version?:number;
  price_updated_at?:string|null;
  id: string;
  source_url?: string;
  price_pending?: boolean;
  image_url?: string;
  image_caption?: string;
  specifications?: Record<string,string>;
  code: string;
  description: string;
  reference: string;
  brand: string;
  category: string;
  sector: string;
  unit: string;
  unit_cost: number;
  unitCost?: number;
  supplier: string;
  manufacturer?: string;
  model?: string;
  voltage?: string;
  current?: string;
  power?: string;
  dimensions?: string;
  weight?: string;
  certifications?: string;
  stock?: number;
  location?: string;
  notes?: string;
  is_custom?: boolean;
  organization_id?: string;
}

// -------------------------------------------------------
// Budgets
// -------------------------------------------------------
export type BudgetStatus =
  | 'rascunho'
  | 'pendente_aprovacao'
  | 'em_analise_tecnica'
  | 'enviado'
  | 'aprovado'
  | 'rejeitado'
  | 'pedido_alteracoes'
  | 'em_execucao'
  | 'aceite'
  | 'expirado'
  | 'concluido';

export interface BudgetItem {
  unit_sale?:number|null;
  cost_source?:{kind:'supplier'|'service'|'freight';id:string;snapshot?:Record<string,unknown>}|null;
  commercial_included?:boolean;
  commercial_section?:string;
  commercial_path?:{id:string;name:string;kind:string}[];
  commercial_kind?:string;
  global_markup?:number;
  global_discount?:number;
  price_pending?: boolean;
  id?: string;
  budget_id?: string;
  code?: string;
  description?: string;
  reference?: string;
  brand?: string;
  category?: string;
  sector?: string;
  unit?: string;
  unit_cost?: number;
  unit_price?: number;
  quantity: number;
  margin?: number;
  discount?: number;
  notes?: string;
  sort_order?: number;
}

export interface CalculatedItem extends BudgetItem {
  pvp: number;
  finalPrice: number;
  subtotal: number;
  totalPrice: number;
}

export interface CommercialDocument {
  title?:string;scope?:string;exclusions?:string;delivery_terms?:string;warranty?:string;
  issuer_name?:string;
  issuer_tax_id?:string;
  issuer_address?:string;
  issuer_email?:string;
  payment_terms?:string;
  public_notes?:string;
}
export interface BudgetPanel {id:string;name:string;serial_number:string}
export type QuoteGroupKind='materials'|'labour'|'engineering'|'installation'|'testing'|'programming'|'assembly'|'transport'|'travel'|'consumables'|'overheads'|'services'|'unclassified';
export interface QuoteGroup {id:string;name:string;kind:QuoteGroupKind}
export interface PanelSpecification {
  reference?:string;type?:string;quantity?:number;
  identification?:string;manufacturer?:string;characteristics?:string;observations?:string;
  state?:'planning'|'estimating'|'review'|'released'|'archived';responsible_id?:string;
  dimensions_verified?:boolean;dimensions_source?:string;
  layout?:PanelLayout;
  document_kinds?:Record<string,'photo'|'schematic'|'technical'|'bom'|'drawing'|'datasheet'|'test'|'delivery'>;
  width?:number;height?:number;depth?:number;hours?:number;
  group_id?:string;group_ids?:string[];
  zones?:{id:string;name:string;kind?:string;bounds?:PanelRectangle}[];
  item_zones?:Record<string,string>;
  attachment_ids?:string[];
}
export type PanelRectangle={x:number;y:number;width:number;height:number};
export type PanelPlacement={x:number;y:number;width?:number;height?:number;source?:string;verified?:boolean};
export type PanelEditorSettings={grid:number;snap:boolean;groups:Record<string,string[]>;locked:string[];rotations:Record<string,0|90|180|270>};
export interface PanelLayout {
 schema:1;
 plate?:PanelRectangle&{source:string;verified:boolean};
 structures:(PanelRectangle&{id:string;kind:'rail'|'duct';label:string;source:string;verified:boolean})[];
 placements:Record<string,PanelPlacement>;
 copies?:Record<string,PanelPlacement&{line_id:string}>;
 editor?:PanelEditorSettings;
}
export interface QuoteStudio {
  schema:1;
  groups:QuoteGroup[];
  assignments:Record<string,string>;
  panel_specs:Record<string,PanelSpecification>;
}
export interface Budget {
  commercial_config?:import('../supabase/functions/_shared/commercial').CommercialConfig;
  studio?:QuoteStudio;
  panels?:BudgetPanel[];
  commercial_document?:CommercialDocument;
  is_example?: boolean;
  id: string;
  ref: string;
  name: string;
  company_id: string | null;
  organization_id?: string;
  company?: Company;
  client_profile_id?: string | null;
  customer_type_id?: string | null;
  version?: number;
  sent_at?: string | null;
  accepted_at?: string | null;
  archived_at?: string | null;
  archived_by?: string | null;
  can_respond?: boolean;
  assigned_to: string | null;
  assignee?: Profile;
  status: BudgetStatus;
  sector: string;
  date: string;
  valid_until: string;
  notes: string;
  client_contact: string;
  client_email: string;
  include_tax: boolean;
  tax_rate: number;
  created_by?: string;
  creator?: Profile;
  created_at?: string;
  updated_at?: string;
  items?: BudgetItem[];
}

/** Concrete editor defaults derived from the shared database model. */
export type EditorCatalogItem = Required<Pick<BudgetItem,'code'|'description'|'unit'|'unit_cost'>> & Partial<Pick<BudgetItem,'id'|'reference'|'brand'|'category'|'sector'>> & {price_pending?:boolean;is_custom?:boolean;image_url?:string;image_caption?:string;price_updated_at?:string|null;specifications?:Record<string,unknown>};
export type EditorBudgetItem = BudgetItem & Required<Pick<BudgetItem,'id'|'code'|'description'|'unit'|'unit_cost'|'quantity'|'margin'|'discount'>>;
export type EditorBudget = Omit<Budget,'items'> & {items:EditorBudgetItem[]};
export type EditorCalculatedItem = EditorBudgetItem & Pick<CalculatedItem,'pvp'|'finalPrice'|'subtotal'|'totalPrice'>;

export type CommunicationChannel = 'email' | 'sms' | 'whatsapp' | 'portal';
export type TimelineVisibility = 'internal' | 'client' | 'both';
export type TimelineEventType =
  | 'created'
  | 'autosaved'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'changes_requested'
  | 'sent'
  | 'viewed'
  | 'accepted'
  | 'expired'
  | 'message'
  | 'attachment'
  | 'version_created'
  | 'status_changed';

export interface BudgetTimelineEvent {
  id: string;
  budget_id: string;
  company_id: string;
  actor_id?: string | null;
  type: TimelineEventType;
  title: string;
  description?: string;
  visibility: TimelineVisibility;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface BudgetAttachment {
  id: string;
  budget_id: string;
  company_id: string;
  uploaded_by?: string | null;
  file_name: string;
  file_path: string;
  mime_type: string;
  size_bytes: number;
  visibility: TimelineVisibility;
  created_at: string;
}

export interface CompanySettings {
  company_id: string;
  default_tax_rate: number;
  default_validity_days: number;
  default_margin: number;
  max_discount: number;
  send_channels: CommunicationChannel[];
  storage_limit_mb: number;
  modules: Record<string, boolean>;
}
