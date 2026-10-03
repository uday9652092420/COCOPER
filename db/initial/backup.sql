--
-- PostgreSQL database dump
--

\restrict EeDat1GqIwSM6OQYB9sVNab379h3NLriGXfl7GO2jTYie1qEbVroxGLLDqvoSUZ

-- Dumped from database version 17.9 (Ubuntu 17.9-1.pgdg24.04+1)
-- Dumped by pg_dump version 18.3 (Ubuntu 18.3-1.pgdg24.04+1)

-- Started on 2026-10-03 18:37:50 CEST

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- TOC entry 2 (class 3079 OID 82650)
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- TOC entry 4195 (class 0 OID 0)
-- Dependencies: 2
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


--
-- TOC entry 923 (class 1247 OID 82688)
-- Name: attendance_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.attendance_status AS ENUM (
    'Present',
    'Absent',
    'Leave'
);


ALTER TYPE public.attendance_status OWNER TO postgres;

--
-- TOC entry 926 (class 1247 OID 82696)
-- Name: customer_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.customer_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.customer_status OWNER TO postgres;

--
-- TOC entry 929 (class 1247 OID 82702)
-- Name: customer_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.customer_type AS ENUM (
    'Premium',
    'Local',
    'Red'
);


ALTER TYPE public.customer_type OWNER TO postgres;

--
-- TOC entry 932 (class 1247 OID 82710)
-- Name: direct_sale_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.direct_sale_status AS ENUM (
    'Draft',
    'Posted',
    'Cancelled'
);


ALTER TYPE public.direct_sale_status OWNER TO postgres;

--
-- TOC entry 935 (class 1247 OID 82718)
-- Name: dispatch_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.dispatch_status AS ENUM (
    'Pending',
    'Dispatched',
    'Delivered',
    'Cancelled'
);


ALTER TYPE public.dispatch_status OWNER TO postgres;

--
-- TOC entry 938 (class 1247 OID 82728)
-- Name: gunny_bag_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.gunny_bag_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.gunny_bag_status OWNER TO postgres;

--
-- TOC entry 941 (class 1247 OID 82734)
-- Name: item_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.item_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.item_status OWNER TO postgres;

--
-- TOC entry 944 (class 1247 OID 82740)
-- Name: labour_gender; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.labour_gender AS ENUM (
    'Male',
    'Female'
);


ALTER TYPE public.labour_gender OWNER TO postgres;

--
-- TOC entry 947 (class 1247 OID 82746)
-- Name: labour_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.labour_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.labour_status OWNER TO postgres;

--
-- TOC entry 950 (class 1247 OID 82752)
-- Name: purchase_invoice_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.purchase_invoice_status AS ENUM (
    'Draft',
    'Posted',
    'Cancelled'
);


ALTER TYPE public.purchase_invoice_status OWNER TO postgres;

--
-- TOC entry 953 (class 1247 OID 82760)
-- Name: purchase_order_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.purchase_order_status AS ENUM (
    'Draft',
    'Confirmed',
    'Cancelled'
);


ALTER TYPE public.purchase_order_status OWNER TO postgres;

--
-- TOC entry 956 (class 1247 OID 82768)
-- Name: supplier_payment_mode; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.supplier_payment_mode AS ENUM (
    'Cash',
    'Bank',
    'UPI'
);


ALTER TYPE public.supplier_payment_mode OWNER TO postgres;

--
-- TOC entry 959 (class 1247 OID 82776)
-- Name: supplier_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.supplier_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.supplier_status OWNER TO postgres;

--
-- TOC entry 962 (class 1247 OID 82782)
-- Name: supplier_type; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.supplier_type AS ENUM (
    'Local',
    'National',
    'International'
);


ALTER TYPE public.supplier_type OWNER TO postgres;

--
-- TOC entry 965 (class 1247 OID 82790)
-- Name: warehouse_status; Type: TYPE; Schema: public; Owner: postgres
--

CREATE TYPE public.warehouse_status AS ENUM (
    'Active',
    'Inactive'
);


ALTER TYPE public.warehouse_status OWNER TO postgres;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- TOC entry 218 (class 1259 OID 82795)
-- Name: app_users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.app_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    username character varying(100) NOT NULL,
    password_hash text NOT NULL,
    full_name character varying(150),
    role character varying(50) DEFAULT 'SUPER_ADMIN'::character varying NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    profile_picture text,
    CONSTRAINT chk_app_users_status CHECK (((status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('INACTIVE'::character varying)::text, ('LOCKED'::character varying)::text])))
);


ALTER TABLE public.app_users OWNER TO postgres;

--
-- TOC entry 219 (class 1259 OID 82806)
-- Name: bag_purchase_lines; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bag_purchase_lines (
    id text NOT NULL,
    purchase_id text NOT NULL,
    bag_type_id text,
    bag_code text,
    bharthi numeric,
    quantity numeric DEFAULT 0,
    rate numeric DEFAULT 0,
    amount numeric DEFAULT 0
);


ALTER TABLE public.bag_purchase_lines OWNER TO postgres;

--
-- TOC entry 220 (class 1259 OID 82814)
-- Name: bag_purchases; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.bag_purchases (
    id text NOT NULL,
    purchase_no text NOT NULL,
    supplier_id text,
    supplier_name text,
    purchase_date date DEFAULT CURRENT_DATE NOT NULL,
    total_amount numeric DEFAULT 0,
    remarks text,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    branch_id uuid
);


ALTER TABLE public.bag_purchases OWNER TO postgres;

--
-- TOC entry 221 (class 1259 OID 82822)
-- Name: branches; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.branches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    branch_code character varying(30),
    branch_name character varying(150) NOT NULL,
    address character varying(250),
    contact_no character varying(30),
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.branches OWNER TO postgres;

--
-- TOC entry 256 (class 1259 OID 87021)
-- Name: cash_bank_expenses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.cash_bank_expenses (
    id text NOT NULL,
    organization_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    expense_date date DEFAULT CURRENT_DATE NOT NULL,
    payment_mode text NOT NULL,
    transaction_type text NOT NULL,
    amount numeric(15,2) NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    approved boolean DEFAULT false NOT NULL,
    attachments jsonb DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT cash_bank_expenses_amount_check CHECK ((amount > (0)::numeric)),
    CONSTRAINT cash_bank_expenses_payment_mode_check CHECK ((payment_mode = ANY (ARRAY['Cash'::text, 'Bank'::text, 'UPI'::text]))),
    CONSTRAINT cash_bank_expenses_transaction_type_check CHECK ((transaction_type = ANY (ARRAY['Expenses'::text, 'Income'::text])))
);


ALTER TABLE public.cash_bank_expenses OWNER TO postgres;

--
-- TOC entry 222 (class 1259 OID 82829)
-- Name: customer_receipts; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customer_receipts (
    id text NOT NULL,
    receipt_no text NOT NULL,
    customer_id text,
    customer_name text,
    receipt_date date DEFAULT CURRENT_DATE NOT NULL,
    amount numeric DEFAULT 0 NOT NULL,
    payment_mode text DEFAULT 'Cash'::text,
    reference_no text,
    remarks text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    invoice_mode text DEFAULT 'Invoice by Invoice'::text NOT NULL,
    invoice_no text,
    organization_id uuid,
    approved boolean DEFAULT false NOT NULL,
    attachment_names text,
    attachment_files text
);


ALTER TABLE public.customer_receipts OWNER TO postgres;

--
-- TOC entry 223 (class 1259 OID 82838)
-- Name: customers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.customers (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    type public.customer_type DEFAULT 'Local'::public.customer_type NOT NULL,
    state text,
    address text,
    mobile text,
    whatsapp text,
    contact_person text,
    contact_person1 text,
    contact_no1 text,
    contact_person2 text,
    contact_no2 text,
    credit_limit numeric DEFAULT 0,
    status public.customer_status DEFAULT 'Active'::public.customer_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    contact_person3 text,
    contact_no3 text
);


ALTER TABLE public.customers OWNER TO postgres;

--
-- TOC entry 224 (class 1259 OID 82847)
-- Name: direct_sale_gunny_bags; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.direct_sale_gunny_bags (
    id text NOT NULL,
    direct_sale_id text NOT NULL,
    gunny_bag_id text NOT NULL,
    bharthi_type_id text,
    quantity numeric DEFAULT 0 NOT NULL,
    rate numeric DEFAULT 0 NOT NULL,
    amount numeric DEFAULT 0 NOT NULL,
    bag_bharthi text
);


ALTER TABLE public.direct_sale_gunny_bags OWNER TO postgres;

--
-- TOC entry 225 (class 1259 OID 82855)
-- Name: direct_sale_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.direct_sale_items (
    id text NOT NULL,
    direct_sale_id text NOT NULL,
    item_id text,
    item_code text,
    item_name text,
    qty numeric DEFAULT 0,
    rate numeric DEFAULT 0,
    amount numeric DEFAULT 0,
    created_at date DEFAULT CURRENT_DATE,
    discount numeric DEFAULT 0 NOT NULL,
    actual_quantity numeric DEFAULT 0 NOT NULL,
    pieces_percentage numeric DEFAULT 0,
    pieces numeric DEFAULT 0 NOT NULL,
    base_cost numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.direct_sale_items OWNER TO postgres;

--
-- TOC entry 226 (class 1259 OID 82866)
-- Name: direct_sales; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.direct_sales (
    id text NOT NULL,
    invoice_no text NOT NULL,
    customer_id text,
    customer_name text,
    sale_date date DEFAULT CURRENT_DATE NOT NULL,
    total_amount numeric DEFAULT 0,
    payment_mode text DEFAULT 'Cash'::text,
    reference_no text,
    remarks text,
    status public.direct_sale_status DEFAULT 'Draft'::public.direct_sale_status,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    organization_id uuid,
    branch_id uuid,
    mode text DEFAULT 'tonage'::text NOT NULL,
    sales_order_no text,
    approved boolean DEFAULT false NOT NULL,
    gunny_bags_total numeric DEFAULT 0 NOT NULL,
    transportation_charges numeric DEFAULT 0 NOT NULL,
    loading_charges numeric DEFAULT 0 NOT NULL,
    outstanding_amount numeric DEFAULT 0 NOT NULL,
    customer_receipt_status boolean DEFAULT false NOT NULL
);


ALTER TABLE public.direct_sales OWNER TO postgres;

--
-- TOC entry 227 (class 1259 OID 82881)
-- Name: gunny_bag_bharthi_types; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.gunny_bag_bharthi_types (
    id text NOT NULL,
    gunny_bag_id text NOT NULL,
    bharthi text NOT NULL,
    stock integer DEFAULT 0 NOT NULL,
    created_at date DEFAULT CURRENT_DATE NOT NULL,
    CONSTRAINT chk_gunny_bag_bharthi_stock CHECK ((stock >= 0))
);


ALTER TABLE public.gunny_bag_bharthi_types OWNER TO postgres;

--
-- TOC entry 253 (class 1259 OID 84017)
-- Name: gunny_bag_branch_stock; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.gunny_bag_branch_stock (
    id text NOT NULL,
    organization_id uuid,
    gunny_bag_id text NOT NULL,
    branch_id uuid NOT NULL,
    stock numeric DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT gunny_bag_branch_stock_stock_check CHECK ((stock >= (0)::numeric))
);


ALTER TABLE public.gunny_bag_branch_stock OWNER TO postgres;

--
-- TOC entry 228 (class 1259 OID 82889)
-- Name: gunny_bags; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.gunny_bags (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    size text,
    rate_per_bag numeric DEFAULT 0,
    opening_stock integer DEFAULT 0,
    status public.gunny_bag_status DEFAULT 'Active'::public.gunny_bag_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    branch_id uuid
);


ALTER TABLE public.gunny_bags OWNER TO postgres;

--
-- TOC entry 229 (class 1259 OID 82898)
-- Name: item_branch_stock; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.item_branch_stock (
    id text NOT NULL,
    organization_id uuid NOT NULL,
    item_id text NOT NULL,
    item_code text NOT NULL,
    branch_id uuid NOT NULL,
    branch_name text NOT NULL,
    stock numeric DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    pieces numeric DEFAULT 0 NOT NULL,
    base_cost numeric DEFAULT 0 NOT NULL,
    CONSTRAINT item_branch_stock_pieces_check CHECK ((pieces >= (0)::numeric)),
    CONSTRAINT item_branch_stock_stock_check CHECK ((stock >= (0)::numeric))
);


ALTER TABLE public.item_branch_stock OWNER TO postgres;

--
-- TOC entry 258 (class 1259 OID 90559)
-- Name: item_stock_ledger; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.item_stock_ledger (
    id text NOT NULL,
    organization_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    item_id text NOT NULL,
    transaction_date date NOT NULL,
    in_quantity_stock numeric,
    out_quantity_stock numeric,
    rate numeric DEFAULT 0 NOT NULL,
    stock_type text NOT NULL,
    source_id text NOT NULL,
    source_number text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT item_stock_ledger_check CHECK ((((stock_type = 'Purchase'::text) AND (in_quantity_stock IS NOT NULL) AND (out_quantity_stock IS NULL)) OR ((stock_type = 'Sales'::text) AND (out_quantity_stock IS NOT NULL) AND (in_quantity_stock IS NULL)))),
    CONSTRAINT item_stock_ledger_stock_type_check CHECK ((stock_type = ANY (ARRAY['Purchase'::text, 'Sales'::text])))
);


ALTER TABLE public.item_stock_ledger OWNER TO postgres;

--
-- TOC entry 230 (class 1259 OID 82907)
-- Name: items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.items (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    category text,
    uom text,
    status public.item_status DEFAULT 'Active'::public.item_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    branch_id uuid,
    branch_wise_stock numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.items OWNER TO postgres;

--
-- TOC entry 231 (class 1259 OID 82915)
-- Name: labour_attendance; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.labour_attendance (
    id text NOT NULL,
    labour_id text,
    attendance_date date NOT NULL,
    status public.attendance_status DEFAULT 'Present'::public.attendance_status NOT NULL,
    in_time text,
    out_time text,
    hours_worked numeric DEFAULT 0,
    overtime_hours numeric DEFAULT 0,
    remarks text,
    created_at date DEFAULT CURRENT_DATE,
    payment_group_id text,
    payment_status text DEFAULT 'Draft'::text NOT NULL,
    payment_created_at timestamp with time zone DEFAULT now() NOT NULL,
    labour_name text DEFAULT ''::text NOT NULL,
    type text DEFAULT 'Regular'::text NOT NULL,
    shift text DEFAULT 'Morning'::text NOT NULL,
    hours numeric DEFAULT 0 NOT NULL,
    morning_ot numeric DEFAULT 0 NOT NULL,
    evening_ot numeric DEFAULT 0 NOT NULL,
    ot_hours numeric DEFAULT 0 NOT NULL,
    ot_rate numeric DEFAULT 150 NOT NULL,
    loading_10_tons_amount numeric DEFAULT 0 NOT NULL,
    loading_20_tons_amount numeric DEFAULT 0 NOT NULL,
    total_ot_amount numeric DEFAULT 0 NOT NULL,
    organization_id uuid
);


ALTER TABLE public.labour_attendance OWNER TO postgres;

--
-- TOC entry 232 (class 1259 OID 82924)
-- Name: labours; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.labours (
    id text NOT NULL,
    labour_name text NOT NULL,
    gender public.labour_gender DEFAULT 'Male'::public.labour_gender NOT NULL,
    contact_number text,
    address text,
    in_time text,
    out_time text,
    overtime_5_8 numeric DEFAULT 0,
    overtime_6_8 numeric DEFAULT 0,
    overtime_7_8 numeric DEFAULT 0,
    overtime_7p_9p numeric DEFAULT 0,
    overtime_7p_10p numeric DEFAULT 0,
    status public.labour_status DEFAULT 'Active'::public.labour_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    loading_10_tons_amount numeric DEFAULT 0,
    loading_20_tons_amount numeric DEFAULT 0
);


ALTER TABLE public.labours OWNER TO postgres;

--
-- TOC entry 233 (class 1259 OID 82938)
-- Name: loading_dispatch; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.loading_dispatch (
    id text NOT NULL,
    dispatch_no text NOT NULL,
    warehouse_id text,
    warehouse_name text,
    vehicle_no text,
    driver_name text,
    dispatch_date date DEFAULT CURRENT_DATE NOT NULL,
    total_quantity numeric DEFAULT 0,
    total_weight numeric DEFAULT 0,
    status public.dispatch_status DEFAULT 'Pending'::public.dispatch_status,
    remarks text,
    created_at date DEFAULT CURRENT_DATE
);


ALTER TABLE public.loading_dispatch OWNER TO postgres;

--
-- TOC entry 254 (class 1259 OID 86942)
-- Name: loading_dispatch_entries; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.loading_dispatch_entries (
    id text NOT NULL,
    dispatch_number text NOT NULL,
    organization_id uuid,
    customer_id text NOT NULL,
    lorry_number text DEFAULT ''::text NOT NULL,
    driver_name text DEFAULT ''::text NOT NULL,
    driver_mobile text DEFAULT ''::text NOT NULL,
    dispatch_status text DEFAULT 'Draft'::text NOT NULL,
    invoice_generated boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    dispatch_date date
);


ALTER TABLE public.loading_dispatch_entries OWNER TO postgres;

--
-- TOC entry 255 (class 1259 OID 86960)
-- Name: loading_dispatch_entry_lines; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.loading_dispatch_entry_lines (
    id text NOT NULL,
    dispatch_id text NOT NULL,
    branch_id text NOT NULL,
    line_date date NOT NULL,
    item_id text NOT NULL,
    bharthi text DEFAULT ''::text NOT NULL,
    quantity numeric DEFAULT 0 NOT NULL,
    loaded_quantity numeric DEFAULT 0 NOT NULL,
    pending_quantity numeric DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


ALTER TABLE public.loading_dispatch_entry_lines OWNER TO postgres;

--
-- TOC entry 234 (class 1259 OID 82948)
-- Name: loading_dispatch_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.loading_dispatch_items (
    id text NOT NULL,
    loading_dispatch_id text NOT NULL,
    item_id text,
    item_code text,
    item_name text,
    qty numeric DEFAULT 0,
    weight numeric DEFAULT 0,
    notes text,
    created_at date DEFAULT CURRENT_DATE
);


ALTER TABLE public.loading_dispatch_items OWNER TO postgres;

--
-- TOC entry 257 (class 1259 OID 90519)
-- Name: mobile_labour_attendance; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.mobile_labour_attendance (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    labour_name character varying(200) NOT NULL,
    user_id uuid NOT NULL,
    attendance_date date DEFAULT CURRENT_DATE NOT NULL,
    in_time timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    out_time timestamp with time zone,
    total_working_hours numeric(10,2) DEFAULT 0 NOT NULL,
    organization_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.mobile_labour_attendance OWNER TO postgres;

--
-- TOC entry 235 (class 1259 OID 82956)
-- Name: organization_code_seq; Type: SEQUENCE; Schema: public; Owner: postgres
--

CREATE SEQUENCE public.organization_code_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.organization_code_seq OWNER TO postgres;

--
-- TOC entry 236 (class 1259 OID 82957)
-- Name: organization_details; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.organization_details (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    gst_no character varying(50),
    pan_no character varying(50),
    cin_no character varying(100),
    website character varying(250),
    logo_url text,
    contact_person character varying(150),
    alternate_contact_no character varying(30),
    email_secondary character varying(200),
    financial_year_start_month smallint DEFAULT 4,
    timezone character varying(100) DEFAULT 'Asia/Kolkata'::character varying,
    currency_code character varying(10) DEFAULT 'INR'::character varying,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT chk_financial_year_month CHECK (((financial_year_start_month >= 1) AND (financial_year_start_month <= 12)))
);


ALTER TABLE public.organization_details OWNER TO postgres;

--
-- TOC entry 237 (class 1259 OID 82969)
-- Name: organization_documents; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.organization_documents (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    doc_type character varying(50) NOT NULL,
    file_name character varying(255),
    mime_type character varying(100),
    file_data text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.organization_documents OWNER TO postgres;

--
-- TOC entry 238 (class 1259 OID 82977)
-- Name: organization_users; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.organization_users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid NOT NULL,
    user_id uuid DEFAULT gen_random_uuid() NOT NULL,
    username character varying(100) NOT NULL,
    password_hash text NOT NULL,
    full_name character varying(150),
    role character varying(30) DEFAULT 'OWNER'::character varying NOT NULL,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    is_primary_user boolean DEFAULT true NOT NULL,
    last_login_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    branch_id uuid,
    email character varying(200),
    mobile_no character varying(30),
    profile_picture text,
    CONSTRAINT organization_users_status_check CHECK (((status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('INACTIVE'::character varying)::text, ('BLOCKED'::character varying)::text, ('Active'::character varying)::text, ('Inactive'::character varying)::text, ('Blocked'::character varying)::text])))
);


ALTER TABLE public.organization_users OWNER TO postgres;

--
-- TOC entry 239 (class 1259 OID 82990)
-- Name: organizations; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.organizations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_code character varying(30) NOT NULL,
    organization_name character varying(200) NOT NULL,
    registration_no character varying(100),
    owner_name character varying(150),
    contact_no character varying(30) NOT NULL,
    email character varying(255) NOT NULL,
    address text,
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    is_profile_completed boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    contact_person_name character varying(150),
    address_line1 character varying(255),
    address_line2 character varying(255),
    city character varying(100),
    pincode character varying(10),
    state character varying(100),
    country character varying(100),
    street character varying(255),
    CONSTRAINT organizations_status_check CHECK (((status)::text = ANY (ARRAY[('ACTIVE'::character varying)::text, ('INACTIVE'::character varying)::text, ('SUSPENDED'::character varying)::text, ('Active'::character varying)::text, ('Inactive'::character varying)::text, ('Suspended'::character varying)::text])))
);


ALTER TABLE public.organizations OWNER TO postgres;

--
-- TOC entry 240 (class 1259 OID 83001)
-- Name: purchase_invoice_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.purchase_invoice_items (
    id text NOT NULL,
    purchase_invoice_id text NOT NULL,
    item_id text,
    quantity_tons numeric DEFAULT 0,
    discount numeric DEFAULT 0,
    actual_quantity numeric DEFAULT 0,
    purchase_cost numeric DEFAULT 0,
    purchase_amount numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    pieces_percentage numeric DEFAULT 0,
    pieces numeric DEFAULT 0 NOT NULL,
    base_cost numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.purchase_invoice_items OWNER TO postgres;

--
-- TOC entry 241 (class 1259 OID 83012)
-- Name: purchase_invoices; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.purchase_invoices (
    id text NOT NULL,
    invoice_no text NOT NULL,
    organization_id uuid,
    supplier_id text,
    branch_id text,
    invoice_date text,
    mode text DEFAULT 'tonage'::text,
    loading_cost numeric DEFAULT 0,
    market_cess numeric DEFAULT 0,
    bags_and_sticks numeric DEFAULT 0,
    freight numeric DEFAULT 0,
    grand_total numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    purchase_order_id text,
    status text DEFAULT 'Draft'::text NOT NULL,
    supplier_payment_receipt_status boolean DEFAULT false NOT NULL,
    outstanding_amount numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.purchase_invoices OWNER TO postgres;

--
-- TOC entry 242 (class 1259 OID 83025)
-- Name: purchase_order_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.purchase_order_items (
    id text NOT NULL,
    purchase_order_id text NOT NULL,
    item_id text,
    quantity numeric DEFAULT 0,
    discount numeric DEFAULT 0,
    actual_quantity numeric DEFAULT 0,
    purchase_cost numeric DEFAULT 0,
    purchase_amount numeric DEFAULT 0,
    amount numeric DEFAULT 0,
    rate numeric,
    created_at timestamp with time zone DEFAULT now(),
    pieces_percentage numeric DEFAULT 0,
    pieces numeric DEFAULT 0 NOT NULL,
    base_cost numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.purchase_order_items OWNER TO postgres;

--
-- TOC entry 243 (class 1259 OID 83037)
-- Name: purchase_orders; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.purchase_orders (
    id text NOT NULL,
    po_number text NOT NULL,
    organization_id uuid,
    supplier_id text,
    warehouse_id text,
    po_date text,
    remarks text,
    status text DEFAULT 'Draft'::text,
    mode text DEFAULT 'tonage'::text,
    created_at timestamp with time zone DEFAULT now(),
    branch_id text,
    purchase_order_invoice_status boolean DEFAULT false NOT NULL
);


ALTER TABLE public.purchase_orders OWNER TO postgres;

--
-- TOC entry 244 (class 1259 OID 83046)
-- Name: role_permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.role_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    role_id uuid NOT NULL,
    permission_code character varying(100) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.role_permissions OWNER TO postgres;

--
-- TOC entry 245 (class 1259 OID 83051)
-- Name: roles; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.roles (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    organization_id uuid,
    role_name character varying(100) NOT NULL,
    description character varying(250),
    status character varying(20) DEFAULT 'ACTIVE'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    is_system_role boolean DEFAULT false NOT NULL
);


ALTER TABLE public.roles OWNER TO postgres;

--
-- TOC entry 246 (class 1259 OID 83058)
-- Name: sales_order_items; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sales_order_items (
    id text NOT NULL,
    sales_order_id text NOT NULL,
    item_id text,
    quantity numeric DEFAULT 0,
    discount numeric DEFAULT 0,
    actual_quantity numeric DEFAULT 0,
    sale_cost numeric DEFAULT 0,
    sale_amount numeric DEFAULT 0,
    amount numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    pieces_percentage numeric DEFAULT 0,
    pieces numeric DEFAULT 0 NOT NULL,
    base_cost numeric DEFAULT 0 NOT NULL
);


ALTER TABLE public.sales_order_items OWNER TO postgres;

--
-- TOC entry 247 (class 1259 OID 83070)
-- Name: sales_orders; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.sales_orders (
    id text NOT NULL,
    so_number text NOT NULL,
    organization_id uuid,
    customer_id text,
    so_date text,
    remarks text,
    source_po_id text,
    po_number text,
    mode text DEFAULT 'tonage'::text,
    total_amount numeric DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    status text DEFAULT 'Draft'::text NOT NULL,
    sales_invoice_status boolean DEFAULT false NOT NULL
);


ALTER TABLE public.sales_orders OWNER TO postgres;

--
-- TOC entry 248 (class 1259 OID 83080)
-- Name: supplier_payments; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.supplier_payments (
    id text NOT NULL,
    payment_number text NOT NULL,
    supplier_id text,
    supplier_name text,
    payment_date date DEFAULT CURRENT_DATE NOT NULL,
    payment_mode public.supplier_payment_mode DEFAULT 'Cash'::public.supplier_payment_mode,
    amount numeric DEFAULT 0 NOT NULL,
    purchase_invoice_id text,
    remarks text,
    created_at date DEFAULT CURRENT_DATE,
    invoice_mode text DEFAULT 'Invoice by Invoice'::text NOT NULL,
    approved boolean DEFAULT false NOT NULL,
    organization_id uuid,
    attachment_names text,
    attachment_files text
);


ALTER TABLE public.supplier_payments OWNER TO postgres;

--
-- TOC entry 249 (class 1259 OID 83089)
-- Name: suppliers; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.suppliers (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    type public.supplier_type DEFAULT 'Local'::public.supplier_type,
    state text,
    address text,
    mobile text,
    whatsapp text,
    contact_person text,
    contact_person1 text,
    contact_no1 text,
    contact_person2 text,
    contact_no2 text,
    opening_balance numeric DEFAULT 0,
    status public.supplier_status DEFAULT 'Active'::public.supplier_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid,
    contact_person3 text,
    contact_no3 text
);


ALTER TABLE public.suppliers OWNER TO postgres;

--
-- TOC entry 250 (class 1259 OID 83098)
-- Name: user_branches; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_branches (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    branch_id uuid NOT NULL,
    is_default boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.user_branches OWNER TO postgres;

--
-- TOC entry 251 (class 1259 OID 83105)
-- Name: user_permissions; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.user_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    permission_code character varying(100) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE public.user_permissions OWNER TO postgres;

--
-- TOC entry 252 (class 1259 OID 83110)
-- Name: warehouses; Type: TABLE; Schema: public; Owner: postgres
--

CREATE TABLE public.warehouses (
    id text NOT NULL,
    code text NOT NULL,
    name text NOT NULL,
    address text,
    manager text,
    contact_number text,
    status public.warehouse_status DEFAULT 'Active'::public.warehouse_status,
    created_at date DEFAULT CURRENT_DATE,
    organization_id uuid
);


ALTER TABLE public.warehouses OWNER TO postgres;

--
-- TOC entry 4149 (class 0 OID 82795)
-- Dependencies: 218
-- Data for Name: app_users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.app_users (id, username, password_hash, full_name, role, status, last_login_at, created_at, updated_at, profile_picture) FROM stdin;
95aa69c2-2c24-4171-90e0-0eccd4f7c373	Uday	$2a$06$JxLqU9D33Bqmo2rwA8SOP.LncccAngGG5dM6kebW7t/mQnoZ4mkM2	Uday	user	ACTIVE	2026-10-01 08:43:53.473746+02	2026-08-28 12:05:39.01559+02	2026-08-28 12:05:39.01559+02	\N
\.


--
-- TOC entry 4150 (class 0 OID 82806)
-- Dependencies: 219
-- Data for Name: bag_purchase_lines; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.bag_purchase_lines (id, purchase_id, bag_type_id, bag_code, bharthi, quantity, rate, amount) FROM stdin;
e407ffc7-78ec-4201-bd32-247945c60692	39321dc9-dc82-4928-b53b-910d01fe8f9b	GB-1788248172607	\N	\N	6000	12	72000
6f910e90-982b-47b7-a046-849b79ce2b2e	b8c7a370-5867-495f-a1d2-529eda5050a0	GB-1788248172607	\N	\N	6000	20	120000
\.


--
-- TOC entry 4151 (class 0 OID 82814)
-- Dependencies: 220
-- Data for Name: bag_purchases; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.bag_purchases (id, purchase_no, supplier_id, supplier_name, purchase_date, total_amount, remarks, created_at, organization_id, branch_id) FROM stdin;
39321dc9-dc82-4928-b53b-910d01fe8f9b	BP-001	SUP-1788256048434	\N	2026-09-01	72000	Good Services	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
b8c7a370-5867-495f-a1d2-529eda5050a0	BP-002	SUP-1788498304343	\N	2026-09-04	120000	Good Services	2026-09-04	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
\.


--
-- TOC entry 4152 (class 0 OID 82822)
-- Dependencies: 221
-- Data for Name: branches; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.branches (id, organization_id, branch_code, branch_name, address, contact_no, status, created_at, updated_at) FROM stdin;
454c041d-a15b-4696-a0a0-a21161915291	1a9ecdc8-26c2-43d0-afa5-be8391433134	AB-01	Ather 1	\N	\N	ACTIVE	2026-08-28 12:32:52.247172+02	2026-08-28 12:32:52.247172+02
dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	55ccf395-d46a-454e-9513-aae83101da2e	SB-01	Moosapet	\N	\N	ACTIVE	2026-08-28 14:42:34.957686+02	2026-08-28 14:42:34.957686+02
fa4fc0c4-3572-40a9-af99-ae3bc06362de	55ccf395-d46a-454e-9513-aae83101da2e	SB-02	Kompally	\N	\N	ACTIVE	2026-08-28 14:42:45.831976+02	2026-08-28 14:42:45.831976+02
f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	RB-01	Jangaon Branch	Ambedkarnagar	9989733018	ACTIVE	2026-09-01 07:38:00.797302+02	2026-09-01 07:38:00.797302+02
85208b82-f731-476b-be46-6de9fd47f757	711212e2-0af4-48a0-9dcc-c27908e0bc57	RB-02	Warangal Branch	Kashibugga	9182492983	ACTIVE	2026-09-01 08:53:46.608448+02	2026-09-01 08:53:46.608448+02
4039b460-48dd-47d4-bcd1-c2b1b27473b1	711212e2-0af4-48a0-9dcc-c27908e0bc57	RB-03	Hanamkonda Industries	Near Hanmakonda Bustand	9989733018	ACTIVE	2026-09-03 09:33:03.109991+02	2026-09-03 09:33:03.109991+02
73e75973-2848-4e15-bc0b-9f12ee50ba59	cc49535c-1a73-4b22-884e-85d50115552e	SB-01	Ameerpet Branch	Hyderabad	2983923808	ACTIVE	2026-09-29 11:13:09.650657+02	2026-09-29 11:13:09.650657+02
07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	cc49535c-1a73-4b22-884e-85d50115552e	SB-02	SR Nagar Branch	Hyderabad	763927393	ACTIVE	2026-09-29 11:13:51.966415+02	2026-09-29 11:13:51.966415+02
a4d5aea7-cf9b-4032-8df5-bfd9193617a3	6e9305b1-0883-4480-99b0-5ebd565ff42f	LB-01	Yeshwanthpoor Branch	Main road beside godowns	9123456780	ACTIVE	2026-09-29 12:21:50.359986+02	2026-09-29 12:21:50.359986+02
355d7357-d40c-4e2b-b124-d34124f5a06c	58f05570-8541-4a3f-9d87-98f121825be0	RB-01	SR Nagar Branch	Hyderabad	2983923808	ACTIVE	2026-09-29 15:11:51.112685+02	2026-09-29 15:11:51.112685+02
3a08f8f8-2c01-40d4-8376-8387d912c09e	58f05570-8541-4a3f-9d87-98f121825be0	RB-02	Ameerpet Branch	Hyderabad	58697979878	ACTIVE	2026-09-29 15:12:08.238575+02	2026-09-29 15:12:08.238575+02
66472969-353e-438b-86ea-1c52e17c32db	033626cd-b94f-447a-b3f3-8ef6d9873c9c	KB-01	kkp branch	kktp , hyd	9876543202	ACTIVE	2026-09-30 06:51:34.157845+02	2026-09-30 06:51:34.157845+02
18fe8690-3dd0-4bbe-b1d2-670ede376f96	5cf68b94-c434-43ec-a87d-d55f42c85f10	SB-01	shareef branch	\N	\N	ACTIVE	2026-09-30 06:56:26.257955+02	2026-09-30 06:56:26.257955+02
e85dd56d-3b7c-424e-90b2-c3621165f3c0	78f86887-9920-4c30-b103-b8b6202546fc	SB-02	SR Nagar Branch	Hyderabad	58697979878	ACTIVE	2026-09-30 11:08:35.816061+02	2026-10-01 06:53:07.001147+02
87fdaa8d-0560-4143-83ea-e6c47f01288b	78f86887-9920-4c30-b103-b8b6202546fc	SB-01	Ameerpet Branch	Hyderabad	2983923808	ACTIVE	2026-09-30 11:08:12.370335+02	2026-10-01 06:53:11.99469+02
\.


--
-- TOC entry 4187 (class 0 OID 87021)
-- Dependencies: 256
-- Data for Name: cash_bank_expenses; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.cash_bank_expenses (id, organization_id, branch_id, expense_date, payment_mode, transaction_type, amount, description, created_at, updated_at, approved, attachments) FROM stdin;
\.


--
-- TOC entry 4153 (class 0 OID 82829)
-- Dependencies: 222
-- Data for Name: customer_receipts; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.customer_receipts (id, receipt_no, customer_id, customer_name, receipt_date, amount, payment_mode, reference_no, remarks, created_at, invoice_mode, invoice_no, organization_id, approved, attachment_names, attachment_files) FROM stdin;
d6973b56-8789-4cd7-8556-3008075b6073	RCP-01	34dd96a3-b51b-4da5-8d62-e20e624644a8	Rama Krish Cocos Trades Suppliers Pvt Ltd	2026-09-04	50000	UPI	\N	Good Services	2026-09-04 00:00:00+02	Invoice by Invoice	RSO-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	t	\N	\N
10e3a95c-4011-4f19-88c7-8f03b75aec14	RCP-02	1958fe64-2af0-4d38-ba91-19d5283f1f03	Uppal Venkateshwara Wholesales Coconuts Shop Pvt Ltd	2026-09-04	455	Cash	\N	Good Services	2026-09-04 00:00:00+02	Cumulative	\N	711212e2-0af4-48a0-9dcc-c27908e0bc57	t	\N	\N
1ec7e6c7-dad2-4c25-a98e-01a9f4f8b3f1	RCP-04	1958fe64-2af0-4d38-ba91-19d5283f1f03	Uppal Venkateshwara Wholesales Coconuts Shop Pvt Ltd	2026-09-10	861990	Cash	\N	Good Services	2026-09-10 09:34:38.984372+02	Cumulative	\N	711212e2-0af4-48a0-9dcc-c27908e0bc57	t	\N	\N
9ba4f8ac-ae71-473f-aa68-005dd0901ab8	RCP-03	1958fe64-2af0-4d38-ba91-19d5283f1f03	Uppal Venkateshwara Wholesales Coconuts Shop Pvt Ltd	2026-09-10	1000000	Cash	\N	Good Services	2026-09-10 09:33:29.66457+02	Invoice by Invoice	RDSO-05	711212e2-0af4-48a0-9dcc-c27908e0bc57	t	\N	\N
\.


--
-- TOC entry 4154 (class 0 OID 82838)
-- Dependencies: 223
-- Data for Name: customers; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.customers (id, code, name, type, state, address, mobile, whatsapp, contact_person, contact_person1, contact_no1, contact_person2, contact_no2, credit_limit, status, created_at, organization_id, contact_person3, contact_no3) FROM stdin;
a9526bb6-5619-409b-b09d-1ba27865e29e	AC-01	Shareef Coco Pvt Ltd	Local	Telangana	Kukatpally	987456324784	987456324784			9876543210		9876543210	0	Active	2026-08-28	1a9ecdc8-26c2-43d0-afa5-be8391433134	\N	\N
d02d65f9-efe0-44e6-932d-349ecea8c060	SC-01	Bhuvanagiri Raju	Premium	Telangana	xxxxxxxx	1234567890	1234567890		Raju				0	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	\N	\N
34dd96a3-b51b-4da5-8d62-e20e624644a8	RC-01	Rama Krish Cocos Trades Suppliers Pvt Ltd	Local	Telangana	Koti Hyderabad	9000200006	9000200006		Rajaiaha	9965826487	Rayyan	9968741256	0	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	Fahad	9645632514
81300e55-0d32-496d-b2cd-1332a350e488	SC-02	TATA SRINU	Local	Telangana	MONDA MARKET\nSECUNDERABAD	9391157742	9391157742						0	Active	2026-09-02	55ccf395-d46a-454e-9513-aae83101da2e		
ac5113b4-d1ff-4cd0-b477-7166b3eaa5e5	SC-03	SHRI SAINATH TRADING	Premium	Maharashtra	VASHI AND VIRAR	7977938822	7977938822						0	Active	2026-09-02	55ccf395-d46a-454e-9513-aae83101da2e		
52572a28-35e6-4f1f-a442-3671af61be7d	SC-04	ARIHANTH ENTERPRISES	Premium	Madhya Pradesh	SATNA	9015230114	9015230114		9015230114				0	Active	2026-09-03	55ccf395-d46a-454e-9513-aae83101da2e		
8e8b805d-e3ad-4847-aad5-9c3ee18db021	SC-05	SRINIVASA RAJU	Local	Telangana	HYDERABAD	12345	12345						0	Active	2026-09-03	55ccf395-d46a-454e-9513-aae83101da2e		
24423f35-7ce4-4543-b67a-b62388a7f194	SC-06	MOOSAPET BALAJI	Local	Telangana	MOOSAPET	12345	12345						0	Active	2026-09-03	55ccf395-d46a-454e-9513-aae83101da2e		
db349671-392e-4158-a45f-e7e4b621713a	SC-07	THANDUR SRINU	Local	Telangana	THANDUR	12345	12345						0	Active	2026-09-03	55ccf395-d46a-454e-9513-aae83101da2e		
1958fe64-2af0-4d38-ba91-19d5283f1f03	RC-02	Uppal Venkateshwara Wholesales Coconuts Shop Pvt Ltd	Local	Telangana	Jangaon Shop	9966851256	9000200006		Saidulu	9658467146	Balaiah	9989733018	0	Active	2026-09-04	711212e2-0af4-48a0-9dcc-c27908e0bc57	Venkateshwarlu	9645632514
3c4b661e-0ad9-42f0-a716-c035cc0c0f75	SC-08	suryapet yedukondalu	Local	Telangana	suryapet	123	123						0	Active	2026-09-25	55ccf395-d46a-454e-9513-aae83101da2e		
730aab62-9941-457c-8183-c91a74ae4edf	SC-09	SATISH PEDDAMMA	Local	Telangana	PEDDAMMA TEMPLE JUBLI HILLS	123	123		12345				0	Active	2026-09-30	55ccf395-d46a-454e-9513-aae83101da2e		
5a43a68e-29c7-4a44-a3f0-23933dd07ed4	SC-10	ASWIN ENTERPRISES	Premium	Maharashtra	L - 42 APMC YARD VASHI NAVI MUMBAI	7045243444	7045243444						0	Active	2026-09-30	55ccf395-d46a-454e-9513-aae83101da2e		
\.


--
-- TOC entry 4155 (class 0 OID 82847)
-- Dependencies: 224
-- Data for Name: direct_sale_gunny_bags; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.direct_sale_gunny_bags (id, direct_sale_id, gunny_bag_id, bharthi_type_id, quantity, rate, amount, bag_bharthi) FROM stdin;
DSGB-1788262785096-0	DS-1788262781835	GB-1788248172607	\N	5	20	100	120
DSGB-1788420984665-0	DS-1788420981258	GB-1788248172607	\N	1	20.85	20.85	120
DSGB-1788427695898-0	DS-1788427695773	GB-1788352148162	\N	3	5	15	3
DSGB-1788428112850-0	DS-1788428112755	GB-1788427992846	\N	200	60	12000	60
\.


--
-- TOC entry 4156 (class 0 OID 82855)
-- Dependencies: 225
-- Data for Name: direct_sale_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.direct_sale_items (id, direct_sale_id, item_id, item_code, item_name, qty, rate, amount, created_at, discount, actual_quantity, pieces_percentage, pieces, base_cost) FROM stdin;
DSL-1787913513601-0	DS-1787913513601	IT-1787913209225	\N	\N	100	70	6300	2026-08-28	10	90	0	0	0
DSL-1787913579600-0	DS-1787913579600	IT-1787913209225	\N	\N	10	60	540	2026-08-28	1	9	0	0	0
DSL-1788262781835-0	DS-1788262781835	IT-1788241162742	\N	\N	100000	35	3496500	2026-09-01	100	99900	0	0	0
DSL-1788352095927-0	DS-1788352095927	IT-1787921243296	\N	\N	1200	60	72000	2026-09-02	0	1200	0	0	0
DSL-1788420934490-0	DS-1788420934490	IT-1788420844473	\N	\N	20	100.96	2013.16	2026-09-03	3	19.940179	0	0	0
DSL-1788420981258-0	DS-1788420981258	IT-1788420844473	\N	\N	9	36.78	257.46	2026-09-03	2	7	0	0	0
DSL-1788427209438-0	DS-1788427209438	IT-1787921243296	\N	\N	9070	0	0	2026-09-03	0	9070	0	0	0
DSL-1788427695773-0	DS-1788427695773	IT-1787921243296	\N	\N	1305	60	78300	2026-09-03	0	1305	0	0	0
DSL-1788428112755-0	DS-1788428112755	IT-1787921243296	\N	\N	5700	55.5	316350	2026-09-03	0	5700	0	0	0
DSL-1788428563737-0	DS-1788428563737	IT-1787921243296	\N	\N	138	60.14	8299.32	2026-09-03	0	138	0	0	0
DSL-1788428771545-0	DS-1788428771545	IT-1787921243296	\N	\N	63	60.32	3800.16	2026-09-03	0	63	0	0	0
DSL-1788428969688-0	DS-1788428969688	IT-1787921243296	\N	\N	9585	58.5	560722.5	2026-09-03	0	9585	0	0	0
DSL-1788429080215-0	DS-1788429080215	IT-1787921243296	\N	\N	790	60.5	47795	2026-09-03	0	790	0	0	0
DSL-1788429149887-0	DS-1788429149887	IT-1787921243296	\N	\N	790	60.05	47439.5	2026-09-03	0	790	0	0	0
DSL-1788499210566-0	DS-1788499210566	IT-1788241162742	\N	\N	10	55.65	445.2	2026-09-04	2	8	0	0	0
DSL-1788957869890-0	DS-1788957869890	IT-1788241162742	\N	\N	2500	130	312000	2026-09-09	100	2400	0	0	0
DSL-1789025560886-0	DS-1789025560886	IT-1788241162742	\N	\N	500	3800	1862000	2026-09-10	10	490	2	0	0
DSL-1790338160966-0	DS-1790338160966	IT-1787921243296	\N	\N	1115	0	0	2026-09-25	0	1115	0	0	0
DSL-1790338544669-0	DS-1790338544669	IT-1787921198944	\N	\N	100	38	3800	2026-09-25	0	100	0	0	0
DSL-1790341338191-0	DS-1790341338191	IT-1787921198944	\N	\N	3220	59	189980	2026-09-25	0	3220	0	0	0
DSL-1790762071019-0	DS-1790762071019	IT-1787921243296	\N	\N	100	20	2000	2026-09-30	0	100	0	0	0
DSL-1790762654514-0	DS-1790762654514	IT-1787921198944	\N	\N	11905	60	714300	2026-09-30	0	11905	0	0	0
\.


--
-- TOC entry 4157 (class 0 OID 82866)
-- Dependencies: 226
-- Data for Name: direct_sales; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.direct_sales (id, invoice_no, customer_id, customer_name, sale_date, total_amount, payment_mode, reference_no, remarks, status, created_at, organization_id, branch_id, mode, sales_order_no, approved, gunny_bags_total, transportation_charges, loading_charges, outstanding_amount, customer_receipt_status) FROM stdin;
DS-1787913513601	ASO-01	a9526bb6-5619-409b-b09d-1ba27865e29e	\N	2026-08-28	6300	Cash	\N	\N	Posted	2026-08-28 00:00:00+02	1a9ecdc8-26c2-43d0-afa5-be8391433134	454c041d-a15b-4696-a0a0-a21161915291	lessing	ASO-01	t	0	0	0	0	f
DS-1787913579600	ASO-02	a9526bb6-5619-409b-b09d-1ba27865e29e	\N	2026-08-28	540	Cash	\N	\N	Posted	2026-08-28 00:00:00+02	1a9ecdc8-26c2-43d0-afa5-be8391433134	454c041d-a15b-4696-a0a0-a21161915291	lessing	\N	t	0	0	0	0	f
DS-1788352095927	SDSO-02	81300e55-0d32-496d-b2cd-1332a350e488	\N	2026-09-01	72480	Cash	\N	\N	Posted	2026-09-02 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	100	0	380	0	f
DS-1788427209438	SDSO-03	ac5113b4-d1ff-4cd0-b477-7166b3eaa5e5	\N	2026-09-01	0	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1788427695773	SDSO-04	81300e55-0d32-496d-b2cd-1332a350e488	\N	2026-09-01	78315	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	15	0	0	0	f
DS-1788428112755	SDSO-05	52572a28-35e6-4f1f-a442-3671af61be7d	\N	2026-09-01	328350	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	12000	0	0	0	f
DS-1788428563737	SDSO-06	8e8b805d-e3ad-4847-aad5-9c3ee18db021	\N	2026-09-01	8300.32	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	1	0	f
DS-1788428771545	SDSO-07	24423f35-7ce4-4543-b67a-b62388a7f194	\N	2026-09-02	3800.16	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1788428969688	SDSO-08	db349671-392e-4158-a45f-e7e4b621713a	\N	2026-09-02	562793	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	2070.5	0	f
DS-1788429080215	SDSO-09	8e8b805d-e3ad-4847-aad5-9c3ee18db021	\N	2026-09-02	47795	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1788429149887	SDSO-10	8e8b805d-e3ad-4847-aad5-9c3ee18db021	\N	2026-09-02	47439.5	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1788262781835	RSO-01	34dd96a3-b51b-4da5-8d62-e20e624644a8	\N	2026-09-01	3499600	Cash	\N	\N	Posted	2026-09-01 00:00:00+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757	lessing	RSO-01	t	100	0	3000	3449600	f
DS-1788420934490	RDSO-02	34dd96a3-b51b-4da5-8d62-e20e624644a8	\N	2026-09-03	2013.16	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	4039b460-48dd-47d4-bcd1-c2b1b27473b1	tonage	\N	t	0	0	0	2013.16	f
DS-1788420981258	RDSO-03	34dd96a3-b51b-4da5-8d62-e20e624644a8	\N	2026-09-03	779.1700000000001	Cash	\N	\N	Posted	2026-09-03 00:00:00+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757	lessing	\N	t	20.85	0	500.86	779.1700000000001	f
DS-1788957869890	RSO-02	34dd96a3-b51b-4da5-8d62-e20e624644a8	\N	2026-09-09	312000	Cash	\N	\N	Posted	2026-09-09 00:00:00+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	4039b460-48dd-47d4-bcd1-c2b1b27473b1	lessing	RSO-03	t	0	0	0	0	f
DS-1788499210566	RDSO-04	1958fe64-2af0-4d38-ba91-19d5283f1f03	\N	2026-09-04	445.2	Cash	\N	\N	Posted	2026-09-04 00:00:00+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	4039b460-48dd-47d4-bcd1-c2b1b27473b1	lessing	\N	t	0	0	0	0	t
DS-1789025560886	RDSO-05	1958fe64-2af0-4d38-ba91-19d5283f1f03	\N	2026-09-10	1862000	Cash	\N	\N	Posted	2026-09-10 09:32:41.377166+02	711212e2-0af4-48a0-9dcc-c27908e0bc57	4039b460-48dd-47d4-bcd1-c2b1b27473b1	tonage	\N	t	0	0	0	0.19999999995343387	f
DS-1790338160966	SDSO-11	81300e55-0d32-496d-b2cd-1332a350e488	\N	2026-09-02	0	Cash	\N	\N	Posted	2026-09-25 14:09:21.245586+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	tonage	\N	f	0	0	0	0	f
DS-1790338544669	SDSO-12	24423f35-7ce4-4543-b67a-b62388a7f194	\N	2026-09-02	3800	Cash	\N	\N	Posted	2026-09-25 14:15:44.835649+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1790341338191	SDSO-13	3c4b661e-0ad9-42f0-a716-c035cc0c0f75	\N	2026-09-02	189980	Cash	\N	\N	Posted	2026-09-25 15:02:18.314541+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	tonage	\N	f	0	0	0	0	f
DS-1790762071019	SDSO-14	24423f35-7ce4-4543-b67a-b62388a7f194	\N	2026-09-03	2000	Cash	\N	\N	Posted	2026-09-30 11:54:31.226064+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	lessing	\N	f	0	0	0	0	f
DS-1790762654514	SDSO-15	5a43a68e-29c7-4a44-a3f0-23933dd07ed4	\N	2026-09-03	714300	Cash	\N	\N	Posted	2026-09-30 12:04:14.65386+02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	tonage	\N	f	0	0	0	0	f
\.


--
-- TOC entry 4158 (class 0 OID 82881)
-- Dependencies: 227
-- Data for Name: gunny_bag_bharthi_types; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.gunny_bag_bharthi_types (id, gunny_bag_id, bharthi, stock, created_at) FROM stdin;
GBT-1787913275031-wpjw90	GB-1787913275020	120-Bharthi	1000	2026-08-28
GBT-1787913275037-gvepa5	GB-1787913275020	150-Bharthi	1500	2026-08-28
GBT-1787921491732-edezsh	GB-1787921491724	80-Bharthi	1000	2026-08-28
GBT-1787921549737-zq1149	GB-1787921549732	80-Bharthi	3000	2026-08-28
\.


--
-- TOC entry 4184 (class 0 OID 84017)
-- Dependencies: 253
-- Data for Name: gunny_bag_branch_stock; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.gunny_bag_branch_stock (id, organization_id, gunny_bag_id, branch_id, stock, created_at, updated_at) FROM stdin;
GBS-1788246448419-fo63bi	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788246448396	85208b82-f731-476b-be46-6de9fd47f757	6000	2026-09-01 09:07:28.395789+02	2026-09-01 09:07:28.395789+02
GBS-1788246448443-a4rnse	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788246448396	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	70000	2026-09-01 09:07:28.395789+02	2026-09-01 09:07:28.395789+02
GBS-1788246489397-gn8jmk	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788246489388	85208b82-f731-476b-be46-6de9fd47f757	5000	2026-09-01 09:08:09.387902+02	2026-09-01 09:08:09.387902+02
GBS-1788246489398-bj1ben	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788246489388	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	9000	2026-09-01 09:08:09.387902+02	2026-09-01 09:08:09.387902+02
GBS-1788248172620-zfmfpb	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788248172607	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	2000	2026-09-01 09:36:12.607112+02	2026-09-01 09:36:12.607112+02
GBS-1788352148177-42ny2d	55ccf395-d46a-454e-9513-aae83101da2e	GB-1788352148162	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	497	2026-09-02 14:29:08.161936+02	2026-09-03 11:28:15.867595+02
GBS-1788428014799-l1ntzx	55ccf395-d46a-454e-9513-aae83101da2e	GB-1788427992846	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	500	2026-09-03 11:33:34.794903+02	2026-09-03 11:35:12.825542+02
GBS-1788248172618-c0utay	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1788248172607	85208b82-f731-476b-be46-6de9fd47f757	16999	2026-09-01 09:36:12.607112+02	2026-09-04 07:12:56.856153+02
GBS-1790341448670-fb0xpv	55ccf395-d46a-454e-9513-aae83101da2e	GB-1790341448634	fa4fc0c4-3572-40a9-af99-ae3bc06362de	0	2026-09-25 15:04:08.63356+02	2026-09-25 15:04:08.63356+02
GBS-1790341448680-yw3ki5	55ccf395-d46a-454e-9513-aae83101da2e	GB-1790341448634	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	1000	2026-09-25 15:04:08.63356+02	2026-09-25 15:04:08.63356+02
GBS-1790760444217-y1hxd0	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790760444200	4039b460-48dd-47d4-bcd1-c2b1b27473b1	2500	2026-09-30 11:27:24.199935+02	2026-09-30 11:27:24.199935+02
GBS-1790760444222-hue76f	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790760444200	85208b82-f731-476b-be46-6de9fd47f757	3500	2026-09-30 11:27:24.199935+02	2026-09-30 11:27:24.199935+02
GBS-1790760444224-45vlle	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790760444200	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	4500	2026-09-30 11:27:24.199935+02	2026-09-30 11:27:24.199935+02
GBS-1790784119633-exqjdw	\N	GB-1790784119618	e85dd56d-3b7c-424e-90b2-c3621165f3c0	1	2026-09-30 18:01:59.617334+02	2026-09-30 18:01:59.617334+02
GBS-1790784119636-ast9ve	\N	GB-1790784119618	87fdaa8d-0560-4143-83ea-e6c47f01288b	10	2026-09-30 18:01:59.617334+02	2026-09-30 18:01:59.617334+02
GBS-1790784119638-3oe9rw	\N	GB-1790784119618	18fe8690-3dd0-4bbe-b1d2-670ede376f96	11	2026-09-30 18:01:59.617334+02	2026-09-30 18:01:59.617334+02
GBS-1790784119639-u79usr	\N	GB-1790784119618	66472969-353e-438b-86ea-1c52e17c32db	11	2026-09-30 18:01:59.617334+02	2026-09-30 18:01:59.617334+02
GBS-1790784119641-t6voax	\N	GB-1790784119618	355d7357-d40c-4e2b-b124-d34124f5a06c	11	2026-09-30 18:01:59.617334+02	2026-09-30 18:01:59.617334+02
GBS-1790784413085-fax3ek	cc49535c-1a73-4b22-884e-85d50115552e	GB-1790784413071	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	22	2026-09-30 18:06:53.070805+02	2026-09-30 18:06:53.070805+02
GBS-1790784413087-5j4ri4	cc49535c-1a73-4b22-884e-85d50115552e	GB-1790784413071	73e75973-2848-4e15-bc0b-9f12ee50ba59	23	2026-09-30 18:06:53.070805+02	2026-09-30 18:06:53.070805+02
GBS-1790828535623-1lb0pl	cc49535c-1a73-4b22-884e-85d50115552e	GB-1790828535582	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	5600	2026-10-01 06:22:15.580552+02	2026-10-01 06:22:15.580552+02
GBS-1790828535628-waqeys	cc49535c-1a73-4b22-884e-85d50115552e	GB-1790828535582	73e75973-2848-4e15-bc0b-9f12ee50ba59	7500	2026-10-01 06:22:15.580552+02	2026-10-01 06:22:15.580552+02
GBS-1790830229918-awu7sn	78f86887-9920-4c30-b103-b8b6202546fc	GB-1790830229886	e85dd56d-3b7c-424e-90b2-c3621165f3c0	2000	2026-10-01 06:50:29.885421+02	2026-10-01 06:50:29.885421+02
GBS-1790830229924-rplqdn	78f86887-9920-4c30-b103-b8b6202546fc	GB-1790830229886	87fdaa8d-0560-4143-83ea-e6c47f01288b	5000	2026-10-01 06:50:29.885421+02	2026-10-01 06:50:29.885421+02
GBS-1790830354459-chfued	78f86887-9920-4c30-b103-b8b6202546fc	GB-1790830354444	87fdaa8d-0560-4143-83ea-e6c47f01288b	6000	2026-10-01 06:52:34.443256+02	2026-10-01 06:52:34.443256+02
GBS-1790830354463-2fztb0	78f86887-9920-4c30-b103-b8b6202546fc	GB-1790830354444	e85dd56d-3b7c-424e-90b2-c3621165f3c0	3000	2026-10-01 06:52:34.443256+02	2026-10-01 06:52:34.443256+02
GBS-1790835285866-uely0m	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790835285855	4039b460-48dd-47d4-bcd1-c2b1b27473b1	2500	2026-10-01 08:14:45.855421+02	2026-10-01 08:14:45.855421+02
GBS-1790835285868-f08eci	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790835285855	85208b82-f731-476b-be46-6de9fd47f757	35000	2026-10-01 08:14:45.855421+02	2026-10-01 08:14:45.855421+02
GBS-1790835285868-5nwgda	711212e2-0af4-48a0-9dcc-c27908e0bc57	GB-1790835285855	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	6000	2026-10-01 08:14:45.855421+02	2026-10-01 08:14:45.855421+02
\.


--
-- TOC entry 4159 (class 0 OID 82889)
-- Dependencies: 228
-- Data for Name: gunny_bags; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.gunny_bags (id, code, name, size, rate_per_bag, opening_stock, status, created_at, organization_id, branch_id) FROM stdin;
GB-1787913275020	AG-01	Jhute	140X150	12	2500	Active	2026-08-28	1a9ecdc8-26c2-43d0-afa5-be8391433134	454c041d-a15b-4696-a0a0-a21161915291
GB-1787921491724	MG-01	Bombay Gunny	24 X 48	37	1000	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4
GB-1787921549732	MG-02	Dmart	24 X 38	20	3000	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4
GB-1788246448396	WG-01	Poly Liner	100*100 cm	16	76000	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
GB-1788246489388	WG-02	Gone Bag	100*100 cm	12	14000	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
GB-1788352148162	MG-03	RED TIKKI	NORMAL	5	500	Active	2026-09-02	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4
GB-1788427992846	MG-04	NIHAL	24 X 36	16	700	Active	2026-09-03	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4
GB-1788248172607	WG-03	Jute Bag	100*100 cm	20	19000	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
GB-1790341448634	MG-05	IB BAGS - KARNATAKA	24 * 42	12	1000	Active	2026-09-25	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4
GB-1790760444200	WG-04	Polyster Bag	100*100 cm	0	10500	Active	2026-09-30	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
GB-1790784119618	GB-01	test	22	20	44	Inactive	2026-09-30	\N	e85dd56d-3b7c-424e-90b2-c3621165f3c0
GB-1790784413071	GB-03	size test	100*100	20	45	Active	2026-09-30	cc49535c-1a73-4b22-884e-85d50115552e	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff
GB-1790828535582	GB-04	Gone Bag	100*100 cm	12	13100	Active	2026-10-01	cc49535c-1a73-4b22-884e-85d50115552e	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff
GB-1790830229886	GB-05	Jute bags	100*100	600	7000	Active	2026-10-01	78f86887-9920-4c30-b103-b8b6202546fc	e85dd56d-3b7c-424e-90b2-c3621165f3c0
GB-1790830354444	GB-06	Laminated PP Bags	100*100	0	9000	Active	2026-10-01	78f86887-9920-4c30-b103-b8b6202546fc	e85dd56d-3b7c-424e-90b2-c3621165f3c0
GB-1790835285855	WG-05	Ameetpet Bag	100*100 cm	0	43500	Active	2026-10-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	85208b82-f731-476b-be46-6de9fd47f757
\.


--
-- TOC entry 4160 (class 0 OID 82898)
-- Dependencies: 229
-- Data for Name: item_branch_stock; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.item_branch_stock (id, organization_id, item_id, item_code, branch_id, branch_name, stock, created_at, updated_at, pieces, base_cost) FROM stdin;
IBS-1788420844822-85208b82-f731-476b-be46-6de9fd47f757	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788420844473	RI-03	85208b82-f731-476b-be46-6de9fd47f757	Warangal Branch	19991	2026-09-03 09:34:04.814094+02	2026-09-29 13:02:38.428831+02	0	0
IBS-1787921199791-fa4fc0c4-3572-40a9-af99-ae3bc06362de	55ccf395-d46a-454e-9513-aae83101da2e	IT-1787921198944	SI-01	fa4fc0c4-3572-40a9-af99-ae3bc06362de	Kompally	20000	2026-08-28 14:46:39.785327+02	2026-08-28 14:46:39.785327+02	0	0
IBS-1787921244465-fa4fc0c4-3572-40a9-af99-ae3bc06362de	55ccf395-d46a-454e-9513-aae83101da2e	IT-1787921243296	SI-02	fa4fc0c4-3572-40a9-af99-ae3bc06362de	Kompally	5000	2026-08-28 14:47:24.462076+02	2026-08-28 14:47:24.462076+02	0	0
IBS-1788241163080-f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788241162742	RI-01	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	Jangaon Branch	30000	2026-09-01 07:39:23.075499+02	2026-09-01 07:39:23.075499+02	0	0
IBS-1788245601476-f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788245601119	RI-02	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	Jangaon Branch	40000	2026-09-01 08:53:21.466772+02	2026-09-01 08:53:21.466772+02	0	0
IBS-1788420844818-4039b460-48dd-47d4-bcd1-c2b1b27473b1	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788420844473	RI-03	4039b460-48dd-47d4-bcd1-c2b1b27473b1	Hanamkonda Industries	9980	2026-09-03 09:34:04.814094+02	2026-09-29 13:02:38.428831+02	0	0
IBS-1788498852811-IT-1788241162742-4039b460-48dd-47d4-bcd1-c2b1b27473b1	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788241162742	RI-01	4039b460-48dd-47d4-bcd1-c2b1b27473b1	Hanamkonda Industries	29490	2026-09-04 07:14:12.793365+02	2026-09-29 13:02:38.428831+02	0	0
IBS-1788420844824-f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788420844473	RI-03	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	Jangaon Branch	60000	2026-09-03 09:34:04.814094+02	2026-09-03 09:34:04.814094+02	0	0
IBS-1788262382971-IT-1788241162742-85208b82-f731-476b-be46-6de9fd47f757	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1788241162742	RI-01	85208b82-f731-476b-be46-6de9fd47f757	Warangal Branch	6000	2026-09-01 13:33:02.948362+02	2026-09-29 13:02:38.428831+02	0	0
IBS-1787913209958-454c041d-a15b-4696-a0a0-a21161915291	1a9ecdc8-26c2-43d0-afa5-be8391433134	IT-1787913209225	AI-01	454c041d-a15b-4696-a0a0-a21161915291	Ather 1	990	2026-08-28 12:33:29.9537+02	2026-09-29 13:02:38.428831+02	0	0
IBS-1787921244463-dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	55ccf395-d46a-454e-9513-aae83101da2e	IT-1787921243296	SI-02	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	Moosapet	19674	2026-08-28 14:47:24.462076+02	2026-09-30 12:09:06.090508+02	0	0
IBS-1790675491831-4039b460-48dd-47d4-bcd1-c2b1b27473b1	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790675491419	RI-04	4039b460-48dd-47d4-bcd1-c2b1b27473b1	Hanamkonda Industries	5000	2026-09-29 11:51:31.825246+02	2026-09-29 11:51:31.825246+02	0	0
IBS-1790675491845-85208b82-f731-476b-be46-6de9fd47f757	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790675491419	RI-04	85208b82-f731-476b-be46-6de9fd47f757	Warangal Branch	1999	2026-09-29 11:51:31.825246+02	2026-09-29 11:51:31.825246+02	0	0
IBS-1790675491848-f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790675491419	RI-04	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	Jangaon Branch	500	2026-09-29 11:51:31.825246+02	2026-09-29 11:51:31.825246+02	0	0
IBS-1790677353632-a4d5aea7-cf9b-4032-8df5-bfd9193617a3	6e9305b1-0883-4480-99b0-5ebd565ff42f	IT-1790677353304	LI-01	a4d5aea7-cf9b-4032-8df5-bfd9193617a3	Yeshwanthpoor Branch	5000	2026-09-29 12:22:33.631528+02	2026-09-29 12:22:33.631528+02	0	0
IBS-1790687159623-4039b460-48dd-47d4-bcd1-c2b1b27473b1	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790687159283	RI-05	4039b460-48dd-47d4-bcd1-c2b1b27473b1	Hanamkonda Industries	5000	2026-09-29 15:05:59.618906+02	2026-09-29 15:05:59.618906+02	0	0
IBS-1790687159626-85208b82-f731-476b-be46-6de9fd47f757	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790687159283	RI-05	85208b82-f731-476b-be46-6de9fd47f757	Warangal Branch	6000	2026-09-29 15:05:59.618906+02	2026-09-29 15:05:59.618906+02	0	0
IBS-1790687159627-f8c8804f-db5c-4abb-82fc-33095a8f7ba8	711212e2-0af4-48a0-9dcc-c27908e0bc57	IT-1790687159283	RI-05	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	Jangaon Branch	500	2026-09-29 15:05:59.618906+02	2026-09-29 15:05:59.618906+02	0	0
IBS-1790743942308-66472969-353e-438b-86ea-1c52e17c32db	033626cd-b94f-447a-b3f3-8ef6d9873c9c	IT-1790743941807	KI-01	66472969-353e-438b-86ea-1c52e17c32db	kkp branch	3000	2026-09-30 06:52:22.297845+02	2026-09-30 06:52:22.297845+02	0	0
IBS-1790759379633-e85dd56d-3b7c-424e-90b2-c3621165f3c0	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759379298	SI-01	e85dd56d-3b7c-424e-90b2-c3621165f3c0	SR Nagar Branch	70	2026-09-30 11:09:39.630424+02	2026-09-30 11:09:39.630424+02	0	0
IBS-1790759379634-87fdaa8d-0560-4143-83ea-e6c47f01288b	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759379298	SI-01	87fdaa8d-0560-4143-83ea-e6c47f01288b	Ameerpet Branch	20	2026-09-30 11:09:39.630424+02	2026-09-30 11:09:39.630424+02	0	0
IBS-1790759638804-e85dd56d-3b7c-424e-90b2-c3621165f3c0	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759638432	SI-02	e85dd56d-3b7c-424e-90b2-c3621165f3c0	SR Nagar Branch	500	2026-09-30 11:13:58.801794+02	2026-09-30 11:13:58.801794+02	0	0
IBS-1790759638807-87fdaa8d-0560-4143-83ea-e6c47f01288b	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759638432	SI-02	87fdaa8d-0560-4143-83ea-e6c47f01288b	Ameerpet Branch	400	2026-09-30 11:13:58.801794+02	2026-09-30 11:13:58.801794+02	0	0
IBS-1790759709953-e85dd56d-3b7c-424e-90b2-c3621165f3c0	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759709614	SI-03	e85dd56d-3b7c-424e-90b2-c3621165f3c0	SR Nagar Branch	200	2026-09-30 11:15:09.947127+02	2026-09-30 11:15:09.947127+02	0	0
IBS-1790759709958-87fdaa8d-0560-4143-83ea-e6c47f01288b	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759709614	SI-03	87fdaa8d-0560-4143-83ea-e6c47f01288b	Ameerpet Branch	350	2026-09-30 11:15:09.947127+02	2026-09-30 11:15:09.947127+02	0	0
IBS-1790759767129-e85dd56d-3b7c-424e-90b2-c3621165f3c0	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759766738	SI-04	e85dd56d-3b7c-424e-90b2-c3621165f3c0	SR Nagar Branch	450	2026-09-30 11:16:07.12458+02	2026-09-30 11:16:07.12458+02	0	0
IBS-1790759767135-87fdaa8d-0560-4143-83ea-e6c47f01288b	78f86887-9920-4c30-b103-b8b6202546fc	IT-1790759766738	SI-04	87fdaa8d-0560-4143-83ea-e6c47f01288b	Ameerpet Branch	500	2026-09-30 11:16:07.12458+02	2026-09-30 11:16:07.12458+02	0	0
IBS-1790759851748-07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	cc49535c-1a73-4b22-884e-85d50115552e	IT-1790759851373	SI-01	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	SR Nagar Branch	3000	2026-09-30 11:17:31.740276+02	2026-09-30 11:17:31.740276+02	0	0
IBS-1790759851755-73e75973-2848-4e15-bc0b-9f12ee50ba59	cc49535c-1a73-4b22-884e-85d50115552e	IT-1790759851373	SI-01	73e75973-2848-4e15-bc0b-9f12ee50ba59	Ameerpet Branch	2000	2026-09-30 11:17:31.740276+02	2026-09-30 11:17:31.740276+02	0	0
IBS-1787921199787-dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	55ccf395-d46a-454e-9513-aae83101da2e	IT-1787921198944	SI-01	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	Moosapet	34775	2026-08-28 14:46:39.785327+02	2026-09-30 12:04:14.65386+02	0	0
IBS-1790834904541-07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	cc49535c-1a73-4b22-884e-85d50115552e	IT-1790834904190	SI-02	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	SR Nagar Branch	3500	2026-10-01 08:08:24.519422+02	2026-10-01 08:08:24.519422+02	0	0
IBS-1790834904548-73e75973-2848-4e15-bc0b-9f12ee50ba59	cc49535c-1a73-4b22-884e-85d50115552e	IT-1790834904190	SI-02	73e75973-2848-4e15-bc0b-9f12ee50ba59	Ameerpet Branch	10000	2026-10-01 08:08:24.519422+02	2026-10-01 08:08:24.519422+02	0	0
\.


--
-- TOC entry 4189 (class 0 OID 90559)
-- Dependencies: 258
-- Data for Name: item_stock_ledger; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.item_stock_ledger (id, organization_id, branch_id, item_id, transaction_date, in_quantity_stock, out_quantity_stock, rate, stock_type, source_id, source_number, created_at) FROM stdin;
ISL-S-DS-1790762071019-IT-1787921243296	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	IT-1787921243296	2026-09-03	\N	100	0	Sales	DS-1790762071019	SDSO-14	2026-09-30 11:54:31.226064+02
ISL-S-DS-1790762654514-IT-1787921198944	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	IT-1787921198944	2026-09-03	\N	11905	0	Sales	DS-1790762654514	SDSO-15	2026-09-30 12:04:14.65386+02
ISL-P-PINV-1790762945937-IT-1787921243296	55ccf395-d46a-454e-9513-aae83101da2e	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	IT-1787921243296	2026-09-02	10120	\N	0	Purchase	PINV-1790762945937	SPI-04	2026-09-30 12:09:06.090508+02
\.


--
-- TOC entry 4161 (class 0 OID 82907)
-- Dependencies: 230
-- Data for Name: items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.items (id, code, name, category, uom, status, created_at, organization_id, branch_id, branch_wise_stock) FROM stdin;
IT-1787913209225	AI-01	Bomda	Coco	Pc	Active	2026-08-28	1a9ecdc8-26c2-43d0-afa5-be8391433134	\N	990
IT-1788245601119	RI-02	Premium Coconut	Food	kgs	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	40000
IT-1790743941807	KI-01	cocount	soft drinks	kgs	Active	2026-09-30	033626cd-b94f-447a-b3f3-8ef6d9873c9c	\N	3000
IT-1788420844473	RI-03	Coconut Water Bottle Swing	Drinks	ltrs	Active	2026-09-03	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	89971
IT-1790759379298	SI-01	Mature Fresh Coconut	Coconut	kg	Active	2026-09-30	78f86887-9920-4c30-b103-b8b6202546fc	\N	90
IT-1790759638432	SI-02	Milling Copra	Coconut	kg	Active	2026-09-30	78f86887-9920-4c30-b103-b8b6202546fc	\N	900
IT-1790759709614	SI-03	Edible Copra	Coconut	kg	Active	2026-09-30	78f86887-9920-4c30-b103-b8b6202546fc	\N	550
IT-1788241162742	RI-01	Coconut Bondam	Drinks	ltrs	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	65490
IT-1790759766738	SI-04	Desiccated Coconut	Coconut	kg	Active	2026-09-30	78f86887-9920-4c30-b103-b8b6202546fc	\N	950
IT-1790759851373	SI-01	Coconut Bondam	Food	kgs	Active	2026-09-30	cc49535c-1a73-4b22-884e-85d50115552e	\N	5000
IT-1787921198944	SI-01	Talakaya	Talakaya	Tons	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	\N	54775
IT-1787921243296	SI-02	Quality	Quality	Tons	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	\N	24674
IT-1790834904190	SI-02	Coconut	Drinks	kgs	Active	2026-10-01	cc49535c-1a73-4b22-884e-85d50115552e	\N	13500
IT-1790675491419	RI-04	Coconut	Food	kgs	Active	2026-09-29	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	7499
IT-1790677353304	LI-01	Coconut Bondam	Drinks	kgs	Active	2026-09-29	6e9305b1-0883-4480-99b0-5ebd565ff42f	\N	5000
IT-1790687159283	RI-05	Coconut Bondam	Food	kgs	Active	2026-09-29	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	11500
\.


--
-- TOC entry 4162 (class 0 OID 82915)
-- Dependencies: 231
-- Data for Name: labour_attendance; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.labour_attendance (id, labour_id, attendance_date, status, in_time, out_time, hours_worked, overtime_hours, remarks, created_at, payment_group_id, payment_status, payment_created_at, labour_name, type, shift, hours, morning_ot, evening_ot, ot_hours, ot_rate, loading_10_tons_amount, loading_20_tons_amount, total_ot_amount, organization_id) FROM stdin;
75b6fcb4-bccd-4074-b37f-e37dfaba4f9f	b6490412-ca21-4604-98da-358ab85ff168	2026-09-15	Present	09:00	18:00	0	0	\N	2026-09-15	LP-mu2ov0eh-883iyyb5	Draft	2026-09-15 15:09:30.954466+02	Deepika	Regular	Both	9	3	2	5	150	1500	2500	4750	711212e2-0af4-48a0-9dcc-c27908e0bc57
29e5f120-8ca7-4183-b33e-147c81cf166c	88102894-1625-4fd3-b8bf-ff4fb5b59938	2026-09-15	Present	09:00	18:00	0	0	\N	2026-09-15	LP-mu2ov0eh-883iyyb5	Draft	2026-09-15 15:09:30.966425+02	Ramulu	Regular	Both	9	3	2	5	150	4	0	754	711212e2-0af4-48a0-9dcc-c27908e0bc57
\.


--
-- TOC entry 4163 (class 0 OID 82924)
-- Dependencies: 232
-- Data for Name: labours; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.labours (id, labour_name, gender, contact_number, address, in_time, out_time, overtime_5_8, overtime_6_8, overtime_7_8, overtime_7p_9p, overtime_7p_10p, status, created_at, organization_id, loading_10_tons_amount, loading_20_tons_amount) FROM stdin;
88102894-1625-4fd3-b8bf-ff4fb5b59938	Ramulu	Male	980000006	Jangaon	10:00 AM	6:00PM	4	3	3	3	5	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	4	0
b6490412-ca21-4604-98da-358ab85ff168	Deepika	Female	9000010000	Uppal , Hyderabad, Telangana	09:34	19:35	3	5	4	4	3	Active	2026-09-15	711212e2-0af4-48a0-9dcc-c27908e0bc57	1500	2500
\.


--
-- TOC entry 4164 (class 0 OID 82938)
-- Dependencies: 233
-- Data for Name: loading_dispatch; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.loading_dispatch (id, dispatch_no, warehouse_id, warehouse_name, vehicle_no, driver_name, dispatch_date, total_quantity, total_weight, status, remarks, created_at) FROM stdin;
\.


--
-- TOC entry 4185 (class 0 OID 86942)
-- Dependencies: 254
-- Data for Name: loading_dispatch_entries; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.loading_dispatch_entries (id, dispatch_number, organization_id, customer_id, lorry_number, driver_name, driver_mobile, dispatch_status, invoice_generated, created_at, dispatch_date) FROM stdin;
D-1789477571120	DISP-1120	711212e2-0af4-48a0-9dcc-c27908e0bc57	1958fe64-2af0-4d38-ba91-19d5283f1f03	TS24AF6213	Siddulu 	9965841245	Draft	f	2026-09-15 15:07:27.674595+02	\N
\.


--
-- TOC entry 4186 (class 0 OID 86960)
-- Dependencies: 255
-- Data for Name: loading_dispatch_entry_lines; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.loading_dispatch_entry_lines (id, dispatch_id, branch_id, line_date, item_id, bharthi, quantity, loaded_quantity, pending_quantity, created_at) FROM stdin;
LDL-1789477647691-0	D-1789477571120	4039b460-48dd-47d4-bcd1-c2b1b27473b1	2026-09-15	IT-1788241162742	Jute Bag 120	650	0	650	2026-09-15 15:07:27.674595+02
\.


--
-- TOC entry 4165 (class 0 OID 82948)
-- Dependencies: 234
-- Data for Name: loading_dispatch_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.loading_dispatch_items (id, loading_dispatch_id, item_id, item_code, item_name, qty, weight, notes, created_at) FROM stdin;
\.


--
-- TOC entry 4188 (class 0 OID 90519)
-- Dependencies: 257
-- Data for Name: mobile_labour_attendance; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.mobile_labour_attendance (id, labour_name, user_id, attendance_date, in_time, out_time, total_working_hours, organization_id, branch_id, created_at, updated_at) FROM stdin;
\.


--
-- TOC entry 4167 (class 0 OID 82957)
-- Dependencies: 236
-- Data for Name: organization_details; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.organization_details (id, organization_id, gst_no, pan_no, cin_no, website, logo_url, contact_person, alternate_contact_no, email_secondary, financial_year_start_month, timezone, currency_code, created_at, updated_at) FROM stdin;
a19d2995-7dd3-4e41-93a3-29500ec63b8d	711212e2-0af4-48a0-9dcc-c27908e0bc57	\N	\N	\N	\N	\N	\N	\N	\N	4	Asia/Kolkata	INR	2026-09-03 09:31:42.913561+02	2026-09-03 09:31:42.913561+02
\.


--
-- TOC entry 4168 (class 0 OID 82969)
-- Dependencies: 237
-- Data for Name: organization_documents; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.organization_documents (id, organization_id, doc_type, file_name, mime_type, file_data, created_at, updated_at) FROM stdin;
\.


--
-- TOC entry 4169 (class 0 OID 82977)
-- Dependencies: 238
-- Data for Name: organization_users; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.organization_users (id, organization_id, user_id, username, password_hash, full_name, role, status, is_primary_user, last_login_at, created_at, updated_at, branch_id, email, mobile_no, profile_picture) FROM stdin;
7cbb38b1-e7db-4742-be13-59fa98c744ab	1a9ecdc8-26c2-43d0-afa5-be8391433134	02d3e0cb-ddad-4260-ab3e-355058a0d4da	Ather	$2b$12$3xvL1n9O2Y43ys90ryS.AuDWu2ozxASjwVZLz8kNp/XmTbSR4RvmS	Ather	OWNER	Active	t	2026-08-28 12:30:45.236092+02	2026-08-28 12:30:34.008089+02	2026-08-28 12:30:34.008089+02	\N	ather@gmail.com	\N	\N
e606fc34-ac91-4cd1-8e5a-8441291f9569	78f86887-9920-4c30-b103-b8b6202546fc	c943c9fb-778e-4fbd-9cb1-559e027e9f33	sales45@gmail.com	$2b$12$wFI6jM4XDTEsJrMVaLmUY.SoNJPTTKFX87/KH7LtZ4wOB4UpSSqoK	Sales person	Sales	ACTIVE	f	\N	2026-09-30 11:06:54.355874+02	2026-09-30 11:06:54.355874+02	\N	sales12@gmail.com	6894730730	\N
6209c5ed-7735-421a-ad6a-8847a63092ef	55ccf395-d46a-454e-9513-aae83101da2e	ad0f47b3-5f69-4cfd-aa87-cfcad590f151	gnrajakumar@gmail.com	$2b$12$ScdiE0LSxAMDknE8fTskuuFa40iCNcM2ItiephFaCAsUym85BwO9O	GN Raja Kumar	Admin	ACTIVE	f	\N	2026-08-28 14:37:33.815228+02	2026-08-28 14:37:33.815228+02	\N	gnrajakumar@gmail.com	9963733374	\N
ab88e6d6-ed50-47db-af3b-82a187b2fe34	711212e2-0af4-48a0-9dcc-c27908e0bc57	2c7472a7-bed3-44ae-877c-d611de48b963	bikshapathi@gmail.com	$2b$12$a6zX5SVd4eBwDmlc3S2GdexqP5s1E99jQnLyLLkJsdDoHBetPTNhW	Bikshapathi	OWNER	Active	t	2026-09-01 07:15:13.716792+02	2026-09-01 07:12:49.085266+02	2026-09-01 07:12:49.085266+02	\N	bikshapathi@gmail.com	\N	\N
b382e018-e246-4860-8a97-4f12f9da35e6	f98a9468-b922-4394-9a33-7eb6656df94a	f412b244-5931-4470-aad9-f286170b6592	sumaya@gmail.com	$2b$12$zqCXmuM9Sl8GvGGtzB0y0ui6rDIVhqY4O3RPmOS7sXgeab8qeysIi	Shaik Sumaya	OWNER	Active	t	2026-09-01 08:14:42.20098+02	2026-09-01 08:11:37.901273+02	2026-09-01 08:11:37.901273+02	\N	fourcolors@abcd.com	\N	\N
b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	072469af-5276-48c7-90ea-1c6cb1402941	166f0f00-5a0e-454c-8853-a2583ef514a6	admin@gmail.com	$2b$12$sczlNs581gQdDrUKImJFPe1FKtXvKG8Rjf7f5cRWqai85OI1p3JC.	admin	OWNER	Active	t	2026-09-02 07:14:25.631885+02	2026-09-02 07:13:41.279481+02	2026-09-02 07:13:41.279481+02	\N	info@abc.com	\N	\N
6358e26c-9736-41ba-94b7-77450cb3477b	78f86887-9920-4c30-b103-b8b6202546fc	0cf9a6d8-b738-46a6-b3af-79e74475043d	labour12@gmail.com	$2b$12$ONavfyXC9uAUlmRCgSmTeusL22TRPCHmRN5evW6b8r8eg2fcQP2dC	Labour	labour	ACTIVE	f	\N	2026-09-30 11:07:46.722791+02	2026-09-30 11:07:46.722791+02	\N	labour76@gmail.com	6585321278	\N
3587588d-8864-4458-8bc9-a60eaaed1a3b	55ccf395-d46a-454e-9513-aae83101da2e	baf91e05-c4c1-47d3-90c3-f847c98bf8fb	namburi.sriram@gmail.com	$2b$12$nHObrGTeduGdXAf.Q1Cwq.pfB6DXj5DHG/d1m5LSUBfp3VPrOMnQu	N Sri Ram	Admin	ACTIVE	f	2026-09-30 11:08:47.823716+02	2026-08-28 14:38:59.76536+02	2026-08-28 14:38:59.76536+02	\N	namburi.sriram@gmail.com	8520920409	\N
beebb04f-5733-4626-a933-c8b15145a3fa	033626cd-b94f-447a-b3f3-8ef6d9873c9c	0445e3b0-9f6f-4eea-8028-601b8bbf8e89	ravi@gmail.com	$2b$12$Rg/1/ffgg69pCY4qxgi8LuIsKNQ7tlgnpgff8QFfT6Iv/e6kLOSka	ravi	OWNER	Active	t	2026-09-30 06:50:25.451567+02	2026-09-30 06:50:09.730008+02	2026-09-30 06:50:09.730008+02	\N	ravi@gmail.com	\N	\N
a93abf11-3b7b-4a73-9a4d-487c9240341c	6e9305b1-0883-4480-99b0-5ebd565ff42f	b3740b9a-781d-4f8e-a801-a7df55a28fdc	tony@gmail.com	$2b$12$Rrz2d3ncF4G8UwQfUDgCzOCIo8IETBeBrcmJ.M.ks98LBoo2NgJIC	Tony Botla	OWNER	Active	t	\N	2026-09-29 12:15:10.959745+02	2026-09-29 12:15:10.959745+02	\N	lulucocos@gmail.com	\N	\N
884e0a64-92b0-4444-85a5-c3e01b5b2b42	6e9305b1-0883-4480-99b0-5ebd565ff42f	be529dc4-f261-4870-8514-9c081c0589a5	tonybotla@gmail.com	$2b$12$Jdr9t4r0xlWJ6KP30Ab/j.ZjFwxrlDNiO2qZt7i6XbPrRFJUZL/mi	Botla Tony	OWNER	ACTIVE	f	\N	2026-09-29 12:17:36.086566+02	2026-09-29 12:17:36.086566+02	\N	tony@gmail.com	9573609868	\N
ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	6e9305b1-0883-4480-99b0-5ebd565ff42f	de7ee60a-88a9-41b8-aac1-446c5bfc733e	udaychennoju@gmail.com	$2b$12$YsbHuwEbhB7DGozQF9rScuQSHSmbWyh1zp10VM.D9BMTgX73zUwhu	uday kumar chennoju	OWNER	ACTIVE	f	2026-09-29 12:20:55.590025+02	2026-09-29 12:20:18.357494+02	2026-09-29 12:20:18.357494+02	\N	udaychennoju@gmail.com	6281407746	\N
3c948ec5-ff18-42a7-8d94-41b896b718d4	5cf68b94-c434-43ec-a87d-d55f42c85f10	72e48ab8-8368-4ae2-aaeb-0e7e17251a00	shareef@gmail.com	$2b$12$2fHVJj0OPEEM0zKQOC.zRuF0cl4HO1wGMfCBv/CBzBQ4MAlR0SAgS	shareef	OWNER	Active	t	2026-09-30 06:56:12.953295+02	2026-09-30 06:56:04.591103+02	2026-09-30 06:56:04.591103+02	\N	shareef@gmail.com	\N	\N
3c48d362-41bb-43b4-acd9-2a25cff169d8	55ccf395-d46a-454e-9513-aae83101da2e	f7199133-2b52-4187-b478-5b2eeb34eb02	cocosap.sriram@gmail.com	$2b$12$FxKnOwu8CipWzSMhvuF0OOX.ZO9K8bglCesyVwcGBRL4RHrO.8xmm	Sri Ram	OWNER	Active	t	2026-09-30 07:42:57.244002+02	2026-08-28 14:30:03.217179+02	2026-08-28 14:30:03.217179+02	\N	cocosap.sriram@gmail.com	\N	\N
0aceb539-6ff9-4822-b991-1319ecaa9b2b	cc49535c-1a73-4b22-884e-85d50115552e	f794a21f-47a9-4698-8516-b20b7996abf9	sales12@gmail.com	$2b$12$76Q9naLh0h7I1q.wYon4b.jgXUYq0KE4aFQToE2QKQK8ioU8lTkZG	Sales person	Sales	ACTIVE	f	2026-09-29 13:19:43.47295+02	2026-09-29 09:42:45.408449+02	2026-09-29 10:23:43.313953+02	\N	sales789@gmail.com	56869099862323	\N
06b64a50-60d0-48c1-a502-981fcdba184b	cc49535c-1a73-4b22-884e-85d50115552e	83dfcf11-7077-4ba1-a87d-6c6c9edb06a5	labour56@gmail.com	$2b$12$V0QcAzSkF6SGurk65yOcS.Co5S9nTNUQgcSCh6g5.z4V5fzJuMjne	Labour	labour	ACTIVE	f	2026-09-29 10:03:48.114211+02	2026-09-29 09:44:04.57305+02	2026-09-29 10:59:38.041115+02	\N	labour67@gmail.com	4768780098	\N
d753901c-ec63-4a77-8e30-338ef83b5127	58f05570-8541-4a3f-9d87-98f121825be0	d15e8f20-bfa4-4da3-82f3-fc68e91e766f	sales89@gmail.com	$2b$12$3lZc0z.fk/VH3ufsu1gC3.okbeHuAmVP70keLy1NTpueKst77oOoC	Sales	Sales	ACTIVE	f	2026-09-30 08:06:17.648267+02	2026-09-29 15:11:05.504727+02	2026-09-29 15:11:05.504727+02	\N	sales45@gmail.com	5645756865	\N
bbe83a08-601a-4179-933f-99c87fdc5fe7	58f05570-8541-4a3f-9d87-98f121825be0	343828e0-73a7-40ab-8bcc-5582f72e8c89	labour45@gmail.com	$2b$12$P5mEv4kYGv8MX6RBRe5fge/sOPkPqNBpzOAyVYK6dCDBt2VvlI0Su	labour	labour	ACTIVE	f	2026-09-30 08:06:48.21231+02	2026-09-29 15:10:12.036397+02	2026-09-29 15:11:16.394501+02	\N	labour123@gmail.com	454576567568	\N
6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	58f05570-8541-4a3f-9d87-98f121825be0	a0052c54-8e6d-4fc4-876b-8f7877d7da38	sanjana1234@gmail.com	$2b$12$itPk0ztGRSeeHGZY5a.V7OrBkjK8EfukBunPgjGSjIys9A/iqHYF2	sanjana kumari mohanty	OWNER	Active	t	2026-09-29 15:06:45.097528+02	2026-09-29 15:06:10.650094+02	2026-09-29 15:06:10.650094+02	\N	sanjana45@gmail.com	\N	\N
cc92d7e1-3f76-439d-b726-85a96790b7cb	78f86887-9920-4c30-b103-b8b6202546fc	4c9b29ae-ea9c-4d01-ac6d-afc7cfd97842	sanjana12@gmail.com	$2b$12$Vw4WSQCKB0UZQOZtkQFjnOsIGFkSl0YcpeGE/dgDM6b8ARuIHWNz2	sanjana kumari mohanty	OWNER	Active	t	2026-09-30 11:04:24.213733+02	2026-09-30 11:03:02.608629+02	2026-09-30 11:03:02.608629+02	\N	sanjana789@gmail.com	\N	\N
e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cc49535c-1a73-4b22-884e-85d50115552e	15cf2a1a-c992-4bd0-9f2a-c2f51aefe9b5	sanjana123@gmail.com	$2b$12$eLaqux7pu7YxEH17Q14o9.u4IU8s9ekAwLE9xXwWGkDi1yOn5q0fi	sanjana kumari mohanty	OWNER	Active	t	2026-09-30 18:04:53.98188+02	2026-09-29 09:25:47.399403+02	2026-09-29 09:25:47.399403+02	\N	sanjana345@gmail.com	\N	\N
1f95d7f2-6f4f-439d-bcef-4f4e4741a150	711212e2-0af4-48a0-9dcc-c27908e0bc57	96f007c0-abbf-44f5-a786-80fc422f3cec	bunny@gmail.com	$2b$12$OiHkVnSDqr.8ZcgvYmM9BuZ9S6ZSAixrF3r3id8UMn31eCMVQ04gS	Bunny Naroju	Admin	ACTIVE	f	2026-10-01 08:14:06.383112+02	2026-09-01 07:21:05.209943+02	2026-09-01 07:21:05.209943+02	\N	bunny@gmail.com	9573609868	\N
\.


--
-- TOC entry 4170 (class 0 OID 82990)
-- Dependencies: 239
-- Data for Name: organizations; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.organizations (id, organization_code, organization_name, registration_no, owner_name, contact_no, email, address, status, is_profile_completed, created_at, updated_at, contact_person_name, address_line1, address_line2, city, pincode, state, country, street) FROM stdin;
1a9ecdc8-26c2-43d0-afa5-be8391433134	ORG-001	Ather	123456	\N	9876543210	ather@gmail.com	\N	Active	f	2026-08-28 12:30:34.008089+02	2026-08-28 12:30:34.008089+02	Ather	Kukatpally	Kukatpally	Hyderabad	589647	Telangana	India	Kukatpally
55ccf395-d46a-454e-9513-aae83101da2e	ORG-002	Sri Satya Coconuts	111111111	\N	8008148148	cocosap.sriram@gmail.com	\N	Active	f	2026-08-28 14:30:03.217179+02	2026-08-28 14:30:03.217179+02	Sri Ram	Moosapet	\N	hyderabad	500081	Telangana	India	Moosapet
f98a9468-b922-4394-9a33-7eb6656df94a	ORG-004	FourColors	\N	\N	1234567890	fourcolors@abcd.com	\N	Active	f	2026-09-01 08:11:37.901273+02	2026-09-01 08:11:37.901273+02	Shaik Sumaya	Ameerpet	Vasavi	hyderabad	500082	Telangana	India	Ameerpet
072469af-5276-48c7-90ea-1c6cb1402941	ORG-005	ABC Technologies	\N	\N	9876543210	info@abc.com	\N	Active	f	2026-09-02 07:13:41.279481+02	2026-09-02 07:13:41.279481+02	admin	Ameerpet	Vasavi	hyderabad	500081	Telangana	India	Ameerpet
711212e2-0af4-48a0-9dcc-c27908e0bc57	ORG-003	Ram Hanuman Cocos Pvt Ltd	RAM0023	N Bikshapathi	9989733018	bikshapathi@gmail.com	\N	Active	t	2026-09-01 07:12:49.085266+02	2026-09-03 09:31:42.913561+02	Bikshapathi	Near hanuman temple	main road	Jangaon	506167	Telangana	India	Industrial Area
cc49535c-1a73-4b22-884e-85d50115552e	ORG-006	Sanjana pvt ltd	gysdjsh232	\N	6372430400	sanjana345@gmail.com	\N	Active	f	2026-09-29 09:25:47.399403+02	2026-09-29 09:25:47.399403+02	sanjana kumari mohanty	Ameerpet , Hyderabad	SR Nagar, Hyderabad	Hyderabad	761018	Telangana	India	Prem Nagar
6e9305b1-0883-4480-99b0-5ebd565ff42f	ORG-007	Lulu Cocos Pvt Ltd	L00586	\N	6281407746	lulucocos@gmail.com	\N	Active	f	2026-09-29 12:15:10.959745+02	2026-09-29 12:15:10.959745+02	Tony Botla	Yeshwanthpur	Near Godowns	Jangaon	506150	Telangana	India	Main Road
58f05570-8541-4a3f-9d87-98f121825be0	ORG-008	Ryzer private limited	123456	\N	6372430400	sanjana45@gmail.com	\N	Active	f	2026-09-29 15:06:10.650094+02	2026-09-29 15:06:10.650094+02	sanjana kumari mohanty	Ameerpet , Hyderabad	SR Nagar, Hyderabad	Hyderabad	761018	Telangana	India	Prem Nagar
033626cd-b94f-447a-b3f3-8ef6d9873c9c	ORG-009	kk coco pvt limited	0001	\N	9876545676	ravi@gmail.com	\N	Active	f	2026-09-30 06:50:09.730008+02	2026-09-30 06:50:09.730008+02	ravi	Hyd	Ameerpet	hyd	500004	Telangana	India	Main street
5cf68b94-c434-43ec-a87d-d55f42c85f10	ORG-010	Shareef Pvt ltd	SO01	\N	1234444444	shareef@gmail.com	\N	Active	f	2026-09-30 06:56:04.591103+02	2026-09-30 06:56:04.591103+02	shareef	sldfafdasdf	\N	city	214562	Andhra Pradesh	India	strreeet
78f86887-9920-4c30-b103-b8b6202546fc	ORG-011	Suman pvt ltd	46348479340	\N	3456789134	sanjana789@gmail.com	\N	Active	f	2026-09-30 11:03:02.608629+02	2026-09-30 11:03:02.608629+02	sanjana kumari mohanty	Ameerpet , Hyderabad	SR Nagar, Hyderabad	Hyderabad	761018	Telangana	India	Prem Nagar
\.


--
-- TOC entry 4171 (class 0 OID 83001)
-- Dependencies: 240
-- Data for Name: purchase_invoice_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.purchase_invoice_items (id, purchase_invoice_id, item_id, quantity_tons, discount, actual_quantity, purchase_cost, purchase_amount, created_at, pieces_percentage, pieces, base_cost) FROM stdin;
PIL-1787913487523-0	PINV-1787913484598	IT-1787913209225	100	10	90	20	1800	2026-08-28 12:38:07.515146+02	0	0	0
PIL-1787925047245-0	PINV-1787925044236	IT-1787921198944	25000	30	24272	53	1286408	2026-08-28 15:50:47.240217+02	0	0	0
PIL-1788262684754-0	PINV-1788262681500	IT-1788241162742	6000	50	5950	20	119000	2026-09-01 13:38:04.74204+02	0	0	0
PIL-1788351679528-0	PINV-1788351679080	IT-1787921243296	24730	0	24730	54	1335420	2026-09-02 14:21:19.520415+02	0	0	0
PIL-1788499124153-0	PINV-1788499121518	IT-1788241162742	100000	100	99900	25	2497500	2026-09-04 07:18:44.133951+02	0	0	0
PIL-1788521616016-0	PINV-1788521396816	IT-1787921243296	9680	290	9390	55	516450	2026-09-04 13:33:36.013281+02	0	0	0
PIL-1788957829827-0	PINV-1788957828754	IT-1788241162742	2500	100	2400	100	240000	2026-09-09 14:43:49.818656+02	0	0	0
PIL-1789025526272-0	PINV-1789025525558	IT-1788241162742	2500	75	2425	3800	9215000	2026-09-10 09:32:06.241298+02	3	0	0
PIL-1790762946099-0	PINV-1790762945937	IT-1787921243296	10120	0.03	10120	0	0	2026-09-30 12:09:06.090508+02	0	0	0
\.


--
-- TOC entry 4172 (class 0 OID 83012)
-- Dependencies: 241
-- Data for Name: purchase_invoices; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.purchase_invoices (id, invoice_no, organization_id, supplier_id, branch_id, invoice_date, mode, loading_cost, market_cess, bags_and_sticks, freight, grand_total, created_at, purchase_order_id, status, supplier_payment_receipt_status, outstanding_amount) FROM stdin;
PINV-1790762945937	SPI-04	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1790762903609	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	02/09/2026	tonage	0	0	0	0	0	2026-09-30 12:09:06.090508+02	\N	Draft	t	0
PINV-1787913484598	API-01	1a9ecdc8-26c2-43d0-afa5-be8391433134	SUP-1787913315712	454c041d-a15b-4696-a0a0-a21161915291	28/08/2026	lessing	1200	100	1800	0	4900	2026-08-28 12:38:07.515146+02	PO-1787913400472	Approved	f	4900
PINV-1787925044236	SPI-01	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1787921659367	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	28/08/2026	tonage	0	0	0	0	1286408	2026-08-28 15:50:47.240217+02	PO-1787922279695	Approved	f	1286408
PINV-1788351679080	SPI-02	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1788349966996	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	02/09/2026	lessing	10000	0	0	0	1345420	2026-09-02 14:21:19.520415+02	\N	Draft	f	1345420
PINV-1788521396816	SPI-03	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1788520899559	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	02/09/2026	lessing	0	0	0	0	516450	2026-09-04 13:29:56.483245+02	\N	Draft	f	516450
PINV-1788262681500	RPI-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788256048434	85208b82-f731-476b-be46-6de9fd47f757	01/09/2026	lessing	0	0	0	0	119000	2026-09-01 13:38:04.74204+02	PO-1788262379715	Approved	t	119000
PINV-1788499121518	RPI-02	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788256048434	4039b460-48dd-47d4-bcd1-c2b1b27473b1	01/09/2026	lessing	800.56	900.36	750.56	742.36	2500693.84	2026-09-04 07:18:44.133951+02	PO-1788262510467	Approved	t	2500693.84
PINV-1788957828754	RPI-03	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788498304343	4039b460-48dd-47d4-bcd1-c2b1b27473b1	09/09/2026	lessing	0	0	0	0	240000	2026-09-09 14:43:49.818656+02	PO-1788957737002	Approved	t	240000
PINV-1789025525558	RPI-04	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788498304343	4039b460-48dd-47d4-bcd1-c2b1b27473b1	10/09/2026	tonage	50000	6000	8000	500	9279500	2026-09-10 09:32:06.241298+02	PO-1789025413157	Approved	t	9279500
\.


--
-- TOC entry 4173 (class 0 OID 83025)
-- Dependencies: 242
-- Data for Name: purchase_order_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.purchase_order_items (id, purchase_order_id, item_id, quantity, discount, actual_quantity, purchase_cost, purchase_amount, amount, rate, created_at, pieces_percentage, pieces, base_cost) FROM stdin;
POL-1787913403380-0	PO-1787913400472	IT-1787913209225	100	10	90	20	1800	1800	\N	2026-08-28 12:36:43.373973+02	0	0	0
POL-1787922281971-0	PO-1787922279695	IT-1787921198944	25000	30	24272	53	1286408	1286408	\N	2026-08-28 15:04:41.962774+02	0	0	0
POL-1788262382958-0	PO-1788262379715	IT-1788241162742	6000	50	5950	20	119000	119000	\N	2026-09-01 13:33:02.948362+02	0	0	0
POL-1788262513718-0	PO-1788262510467	IT-1788241162742	100000	100	99900	25	2497500	2497500	\N	2026-09-01 13:35:13.706955+02	0	0	0
POL-1788351614749-0	PO-1788351614232	IT-1787921243296	24730	0	24730	54	1335420	1335420	\N	2026-09-02 14:20:14.69429+02	0	0	0
POL-1788498852800-0	PO-1788498850165	IT-1788241162742	25000	100	24900	25	622500	622500	\N	2026-09-04 07:14:12.793365+02	0	0	0
POL-1788498880048-0	PO-1788498877421	IT-1788241162742	3000	100	2900	25	72500	72500	\N	2026-09-04 07:14:40.041045+02	0	0	0
POL-1788523170046-0	PO-1788523170409	IT-1787921243296	9680	290	9390	55	516450	516450	\N	2026-09-04 13:59:30.039624+02	0	0	0
POL-1788957738086-0	PO-1788957737002	IT-1788241162742	2500	100	2400	100	240000	240000	\N	2026-09-09 14:42:18.078902+02	0	0	0
POL-1789025413730-0	PO-1789025413157	IT-1788241162742	2500	75	2425	3800	9215000	9215000	\N	2026-09-10 09:30:13.710891+02	3	0	0
\.


--
-- TOC entry 4174 (class 0 OID 83037)
-- Dependencies: 243
-- Data for Name: purchase_orders; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.purchase_orders (id, po_number, organization_id, supplier_id, warehouse_id, po_date, remarks, status, mode, created_at, branch_id, purchase_order_invoice_status) FROM stdin;
PO-1787913400472	APO-01	1a9ecdc8-26c2-43d0-afa5-be8391433134	SUP-1787913315712		2026-08-28		Invoiced	lessing	2026-08-28 12:36:43.373973+02		t
PO-1787922279695	SPO-01	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1787921659367		2026-08-28		Invoiced	tonage	2026-08-28 15:04:41.962774+02		t
PO-1788262379715	RPO-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788256048434		2026-09-01	Good Services 	Invoiced	lessing	2026-09-01 13:33:02.948362+02	85208b82-f731-476b-be46-6de9fd47f757	t
PO-1788498850165	RPO-03	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788256048434		2026-09-04	Good Services 	Draft	lessing	2026-09-04 07:14:12.793365+02	4039b460-48dd-47d4-bcd1-c2b1b27473b1	f
PO-1788498877421	RPO-04	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788498304343		2026-09-04	Good Products 	Approved	lessing	2026-09-04 07:14:40.041045+02		f
PO-1788262510467	RPO-02	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788256048434		2026-09-01		Invoiced	lessing	2026-09-01 13:35:13.706955+02		t
PO-1788351614232	SPO-02	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1788349966996		2026-09-01		Approved	lessing	2026-09-02 14:20:14.69429+02	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	f
PO-1788523170409	SPO-03	55ccf395-d46a-454e-9513-aae83101da2e	SUP-1788520899559		2026-09-02		Draft	lessing	2026-09-04 13:59:30.039624+02	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	f
PO-1788957737002	RPO-05	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788498304343		2026-09-09	Good Services 	Invoiced	lessing	2026-09-09 14:42:18.078902+02	4039b460-48dd-47d4-bcd1-c2b1b27473b1	t
PO-1789025413157	RPO-06	711212e2-0af4-48a0-9dcc-c27908e0bc57	SUP-1788498304343		2026-09-10		Invoiced	tonagePercentage	2026-09-10 09:30:13.710891+02	4039b460-48dd-47d4-bcd1-c2b1b27473b1	t
\.


--
-- TOC entry 4175 (class 0 OID 83046)
-- Dependencies: 244
-- Data for Name: role_permissions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.role_permissions (id, role_id, permission_code, created_at) FROM stdin;
c0ee1f32-6ff3-4a41-b808-583aed3a15d5	25425399-fa56-4ad5-b01a-297b18c41c86	dashboard.read	2026-08-28 12:30:34.008089+02
fba05d03-a288-476b-b872-f2dd3e7f14ba	25425399-fa56-4ad5-b01a-297b18c41c86	dashboard.create	2026-08-28 12:30:34.008089+02
58132ef9-be5d-4906-93b1-8d0c4133db6e	25425399-fa56-4ad5-b01a-297b18c41c86	dashboard.edit	2026-08-28 12:30:34.008089+02
e7fd1588-afd8-4b7f-bd12-d4ce9a57464f	25425399-fa56-4ad5-b01a-297b18c41c86	dashboard.delete	2026-08-28 12:30:34.008089+02
6370b27d-bb9e-4cc9-89be-210aa6dfacec	25425399-fa56-4ad5-b01a-297b18c41c86	dashboard.approve	2026-08-28 12:30:34.008089+02
7e4eb93b-287c-4dd2-9be9-ccec306888c9	25425399-fa56-4ad5-b01a-297b18c41c86	organization.read	2026-08-28 12:30:34.008089+02
f094c936-a1ad-4324-8cde-02a6d5829176	25425399-fa56-4ad5-b01a-297b18c41c86	organization.create	2026-08-28 12:30:34.008089+02
e2df7933-cf60-4c84-894c-3155b025fcac	25425399-fa56-4ad5-b01a-297b18c41c86	organization.edit	2026-08-28 12:30:34.008089+02
029e5b38-0176-44bd-b8a1-34cd4ab05138	25425399-fa56-4ad5-b01a-297b18c41c86	organization.delete	2026-08-28 12:30:34.008089+02
db157459-d2cf-4194-b116-eb5013af7c65	25425399-fa56-4ad5-b01a-297b18c41c86	organization.approve	2026-08-28 12:30:34.008089+02
63eb0827-72e9-433e-ad90-6df80bd3fb0e	25425399-fa56-4ad5-b01a-297b18c41c86	item.read	2026-08-28 12:30:34.008089+02
6c0d1ebc-4734-47c1-ba84-da9b5741b93e	25425399-fa56-4ad5-b01a-297b18c41c86	item.create	2026-08-28 12:30:34.008089+02
3f454e8e-ffb7-4ee2-99c9-59a982ce0ca0	25425399-fa56-4ad5-b01a-297b18c41c86	item.edit	2026-08-28 12:30:34.008089+02
4de26779-dbe0-4ffb-9ca1-9bf6f9f00212	25425399-fa56-4ad5-b01a-297b18c41c86	item.delete	2026-08-28 12:30:34.008089+02
34486eed-6c1a-43e4-9772-280283b233b7	25425399-fa56-4ad5-b01a-297b18c41c86	item.approve	2026-08-28 12:30:34.008089+02
84f6ef9d-0a72-4313-92e9-686b9a5049b0	25425399-fa56-4ad5-b01a-297b18c41c86	gunnybag.read	2026-08-28 12:30:34.008089+02
6ab1da96-a597-49da-b676-7ae6c63f4de4	25425399-fa56-4ad5-b01a-297b18c41c86	gunnybag.create	2026-08-28 12:30:34.008089+02
9c56fb60-0092-4f4b-be26-4eb556226372	25425399-fa56-4ad5-b01a-297b18c41c86	gunnybag.edit	2026-08-28 12:30:34.008089+02
9a1ef9d9-801e-4322-89c3-81b32478d87b	25425399-fa56-4ad5-b01a-297b18c41c86	gunnybag.delete	2026-08-28 12:30:34.008089+02
b9cdfebf-c7f9-466c-a95f-2f8dbd37339b	25425399-fa56-4ad5-b01a-297b18c41c86	gunnybag.approve	2026-08-28 12:30:34.008089+02
d00ab9fb-7281-43f2-b63e-97c292117f5d	25425399-fa56-4ad5-b01a-297b18c41c86	supplier.read	2026-08-28 12:30:34.008089+02
77c59236-7948-4d64-89fa-d55d35f7405a	25425399-fa56-4ad5-b01a-297b18c41c86	supplier.create	2026-08-28 12:30:34.008089+02
0a4040c6-a7b3-46ea-b721-60a8a2166593	25425399-fa56-4ad5-b01a-297b18c41c86	supplier.edit	2026-08-28 12:30:34.008089+02
e1452da6-877c-4af6-afdc-892e7c715700	25425399-fa56-4ad5-b01a-297b18c41c86	supplier.delete	2026-08-28 12:30:34.008089+02
b02d352f-841b-401e-8fdc-58e7df0d4681	25425399-fa56-4ad5-b01a-297b18c41c86	supplier.approve	2026-08-28 12:30:34.008089+02
57efd8a0-1aeb-4ba9-9618-5dff88c0eab7	25425399-fa56-4ad5-b01a-297b18c41c86	customer.read	2026-08-28 12:30:34.008089+02
b406b706-890d-40a2-b1d3-d2b9287ba7f7	25425399-fa56-4ad5-b01a-297b18c41c86	customer.create	2026-08-28 12:30:34.008089+02
eeab6654-0943-463b-b016-b03e75a92146	25425399-fa56-4ad5-b01a-297b18c41c86	customer.edit	2026-08-28 12:30:34.008089+02
0a90f3d0-9ba6-4554-b5eb-c0c0dccca8b6	25425399-fa56-4ad5-b01a-297b18c41c86	customer.delete	2026-08-28 12:30:34.008089+02
90381dda-43c3-4d23-bb34-f2f2fb6cbe62	25425399-fa56-4ad5-b01a-297b18c41c86	customer.approve	2026-08-28 12:30:34.008089+02
b115753f-3d58-4608-bc03-f59b19abc37a	25425399-fa56-4ad5-b01a-297b18c41c86	labour.read	2026-08-28 12:30:34.008089+02
32887d66-db6a-4250-9526-9274c46f6072	25425399-fa56-4ad5-b01a-297b18c41c86	labour.create	2026-08-28 12:30:34.008089+02
3e30939e-03c0-4938-af16-9f99f6483349	25425399-fa56-4ad5-b01a-297b18c41c86	labour.edit	2026-08-28 12:30:34.008089+02
ff16ab2c-ef8c-4235-99ce-86e59dd6b7bf	25425399-fa56-4ad5-b01a-297b18c41c86	labour.delete	2026-08-28 12:30:34.008089+02
b61cacff-ba2c-4a03-9ab4-dbe4d56e19c9	25425399-fa56-4ad5-b01a-297b18c41c86	labour.approve	2026-08-28 12:30:34.008089+02
467e39b5-fa80-4d55-9ca5-33829763c1af	25425399-fa56-4ad5-b01a-297b18c41c86	bagpurchase.read	2026-08-28 12:30:34.008089+02
0e36a4f5-eee3-4dd4-aba1-f76056f44b8f	25425399-fa56-4ad5-b01a-297b18c41c86	bagpurchase.create	2026-08-28 12:30:34.008089+02
20ddea95-bdec-4f0e-90e2-f280491697d8	25425399-fa56-4ad5-b01a-297b18c41c86	bagpurchase.edit	2026-08-28 12:30:34.008089+02
6b27ab81-8bcf-4ec5-a130-b6ee6b498f67	25425399-fa56-4ad5-b01a-297b18c41c86	bagpurchase.delete	2026-08-28 12:30:34.008089+02
5fde277b-8cfd-4ec4-861a-6c1cc508fa96	25425399-fa56-4ad5-b01a-297b18c41c86	bagpurchase.approve	2026-08-28 12:30:34.008089+02
b2f5377d-8b2b-4b2b-af12-1526023086df	25425399-fa56-4ad5-b01a-297b18c41c86	roles.read	2026-08-28 12:30:34.008089+02
aec21055-d5f9-48dc-8fce-61e15d857692	25425399-fa56-4ad5-b01a-297b18c41c86	roles.create	2026-08-28 12:30:34.008089+02
8067871d-ac79-4c3a-8ca4-07ed9f87e12d	25425399-fa56-4ad5-b01a-297b18c41c86	roles.edit	2026-08-28 12:30:34.008089+02
769cdd69-5d1d-44cf-9647-be3b39e9ffa5	25425399-fa56-4ad5-b01a-297b18c41c86	roles.delete	2026-08-28 12:30:34.008089+02
b86669a1-7cf4-456a-8b2e-525b894f26c8	25425399-fa56-4ad5-b01a-297b18c41c86	roles.approve	2026-08-28 12:30:34.008089+02
c1fdd8fd-7b81-48a5-8d29-265745c3a5fa	25425399-fa56-4ad5-b01a-297b18c41c86	users.read	2026-08-28 12:30:34.008089+02
0e2c476c-c3ab-426e-9399-18646baa52ae	25425399-fa56-4ad5-b01a-297b18c41c86	users.create	2026-08-28 12:30:34.008089+02
03c77e49-5750-4e3e-89f9-3b0bb24470a6	25425399-fa56-4ad5-b01a-297b18c41c86	users.edit	2026-08-28 12:30:34.008089+02
2c1a75eb-2225-459f-b31b-cc4f9e8bf823	25425399-fa56-4ad5-b01a-297b18c41c86	users.delete	2026-08-28 12:30:34.008089+02
1240626d-c4e4-4af5-a605-319601b28f4d	25425399-fa56-4ad5-b01a-297b18c41c86	users.approve	2026-08-28 12:30:34.008089+02
321b6a17-6ad1-4bcc-b5b9-c267cad969dd	25425399-fa56-4ad5-b01a-297b18c41c86	user-permission.read	2026-08-28 12:30:34.008089+02
61c48d6b-b151-430a-b42e-d0935cb841b2	25425399-fa56-4ad5-b01a-297b18c41c86	user-permission.create	2026-08-28 12:30:34.008089+02
642dc47f-bf8b-4f90-8e9f-0574397f8f48	25425399-fa56-4ad5-b01a-297b18c41c86	user-permission.edit	2026-08-28 12:30:34.008089+02
47482e16-0926-4c58-9063-fbf23e02f455	25425399-fa56-4ad5-b01a-297b18c41c86	user-permission.delete	2026-08-28 12:30:34.008089+02
d5c09751-6ddf-4a47-9841-e4d796efda35	25425399-fa56-4ad5-b01a-297b18c41c86	user-permission.approve	2026-08-28 12:30:34.008089+02
6823994e-0e59-4c42-979f-fc349ba72a9d	25425399-fa56-4ad5-b01a-297b18c41c86	branches.read	2026-08-28 12:30:34.008089+02
57cb8879-d8be-484f-b928-3abfbe623deb	25425399-fa56-4ad5-b01a-297b18c41c86	branches.create	2026-08-28 12:30:34.008089+02
72c91be5-b3b0-478c-810c-833737593abf	25425399-fa56-4ad5-b01a-297b18c41c86	branches.edit	2026-08-28 12:30:34.008089+02
d5e486fd-dbf1-43a9-94d9-d0092c49d2ea	25425399-fa56-4ad5-b01a-297b18c41c86	branches.delete	2026-08-28 12:30:34.008089+02
f9d74629-c117-4f64-94a8-c8a657273bdc	25425399-fa56-4ad5-b01a-297b18c41c86	branches.approve	2026-08-28 12:30:34.008089+02
3ac2ca8f-caf2-4cdf-91ab-3b46c34e85b6	25425399-fa56-4ad5-b01a-297b18c41c86	branch-master.read	2026-08-28 12:30:34.008089+02
f5b19609-031b-4209-aa18-b1cec5513a8a	25425399-fa56-4ad5-b01a-297b18c41c86	branch-master.create	2026-08-28 12:30:34.008089+02
cf8f72c5-df58-4371-8a70-c051c26a9674	25425399-fa56-4ad5-b01a-297b18c41c86	branch-master.edit	2026-08-28 12:30:34.008089+02
702bbafc-3db7-470e-9230-35e83a7459ce	25425399-fa56-4ad5-b01a-297b18c41c86	branch-master.delete	2026-08-28 12:30:34.008089+02
2793b640-2e02-4780-a495-c61c438ad0ac	25425399-fa56-4ad5-b01a-297b18c41c86	branch-master.approve	2026-08-28 12:30:34.008089+02
6c50b97c-875a-4eb0-9636-9854a736dcba	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-order.read	2026-08-28 12:30:34.008089+02
e04a2ffa-4488-4f3f-9a9e-b420afb961b6	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-order.create	2026-08-28 12:30:34.008089+02
4cc30445-979e-40d6-9e7f-a48d9c33dd3c	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-order.edit	2026-08-28 12:30:34.008089+02
cd64b93d-8fb2-454c-bb19-0d3e0edb8f18	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-order.delete	2026-08-28 12:30:34.008089+02
df5a4f0e-11b4-41ca-b262-6f59ce9e42fc	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-order.approve	2026-08-28 12:30:34.008089+02
407e29c6-5a33-4361-8313-6d9eb7ab30be	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-invoice.read	2026-08-28 12:30:34.008089+02
17d1eb1f-9d02-42a6-800e-9e6f843c6b1c	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-invoice.create	2026-08-28 12:30:34.008089+02
d4add741-4ba3-4ff4-8a2f-c728b4911cfd	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-invoice.edit	2026-08-28 12:30:34.008089+02
62f177b9-8081-49a4-9ac9-954be7c997e4	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-invoice.delete	2026-08-28 12:30:34.008089+02
e4c62dc5-ab8f-47a3-83ff-1fc76bdda699	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-invoice.approve	2026-08-28 12:30:34.008089+02
2f440121-5204-4b3d-ba2f-878ca185e4f6	25425399-fa56-4ad5-b01a-297b18c41c86	sales.read	2026-08-28 12:30:34.008089+02
16c7d2c5-2b15-4d07-b792-e7afb9d3844f	25425399-fa56-4ad5-b01a-297b18c41c86	sales.create	2026-08-28 12:30:34.008089+02
3b37a844-4509-4dad-8da7-1099814508d9	25425399-fa56-4ad5-b01a-297b18c41c86	sales.edit	2026-08-28 12:30:34.008089+02
6321244d-3dca-420e-835f-121672de3190	25425399-fa56-4ad5-b01a-297b18c41c86	sales.delete	2026-08-28 12:30:34.008089+02
14eb153a-7360-4f59-bfcf-5fa3c18d178b	25425399-fa56-4ad5-b01a-297b18c41c86	sales.approve	2026-08-28 12:30:34.008089+02
bc7194d6-9e58-444a-ba45-cb87964bbd47	25425399-fa56-4ad5-b01a-297b18c41c86	loading-dispatch.read	2026-08-28 12:30:34.008089+02
229e03cd-41c4-44c4-9ea1-727e515be73f	25425399-fa56-4ad5-b01a-297b18c41c86	loading-dispatch.create	2026-08-28 12:30:34.008089+02
54aaa151-e715-476d-98b2-ab0d88b6169a	25425399-fa56-4ad5-b01a-297b18c41c86	loading-dispatch.edit	2026-08-28 12:30:34.008089+02
0c274185-bf7f-4fc4-97c6-0f62a137d4ce	25425399-fa56-4ad5-b01a-297b18c41c86	loading-dispatch.delete	2026-08-28 12:30:34.008089+02
43cb069c-0c2c-46be-9851-83aee940041b	25425399-fa56-4ad5-b01a-297b18c41c86	loading-dispatch.approve	2026-08-28 12:30:34.008089+02
ec758b43-6d19-44b4-9a87-49ef545bca9c	25425399-fa56-4ad5-b01a-297b18c41c86	customer-receipt.read	2026-08-28 12:30:34.008089+02
ae61c4ca-96a4-4476-8f86-272627489fe9	25425399-fa56-4ad5-b01a-297b18c41c86	customer-receipt.create	2026-08-28 12:30:34.008089+02
deec4d93-4950-4ac4-a4ad-0217e2dace6b	25425399-fa56-4ad5-b01a-297b18c41c86	customer-receipt.edit	2026-08-28 12:30:34.008089+02
ef675bb8-4881-4905-8648-5a2b7118e4a6	25425399-fa56-4ad5-b01a-297b18c41c86	customer-receipt.delete	2026-08-28 12:30:34.008089+02
cdd2ad01-3e71-4eb0-b73e-91b2fe9336a5	25425399-fa56-4ad5-b01a-297b18c41c86	customer-receipt.approve	2026-08-28 12:30:34.008089+02
e9af5146-10a6-43ff-b584-f0273712bab6	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-payment.read	2026-08-28 12:30:34.008089+02
36641ce3-bb2f-442f-a79a-e6d77b4d3b49	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-payment.create	2026-08-28 12:30:34.008089+02
27f74cd3-e99d-478b-9ebf-bdd14b78bbf3	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-payment.edit	2026-08-28 12:30:34.008089+02
64783d9f-065f-4635-bc92-7c5a532a95ff	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-payment.delete	2026-08-28 12:30:34.008089+02
b6771c40-f532-4387-8d38-4c55c7db4b09	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-payment.approve	2026-08-28 12:30:34.008089+02
c7f85743-f1a7-47cb-84fc-ed0fa8c2d839	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance.read	2026-08-28 12:30:34.008089+02
85445ed9-5335-4795-8ac5-37b2bf2e6499	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance.create	2026-08-28 12:30:34.008089+02
a06e04c7-0484-4535-a981-f7d5ce8e737d	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance.edit	2026-08-28 12:30:34.008089+02
addf031d-f242-4dbd-943d-111078222b5a	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance.delete	2026-08-28 12:30:34.008089+02
ee8ce006-fd43-4641-a3e2-16c571136bb5	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance.approve	2026-08-28 12:30:34.008089+02
a64bf239-f744-4a4c-a598-08323c55ae3d	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-register.read	2026-08-28 12:30:34.008089+02
4db0294b-20d4-427d-8d1c-6d12d52c0ab5	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-register.create	2026-08-28 12:30:34.008089+02
b9e44d26-df05-4c41-b4d6-fa7b7745cfb1	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-register.edit	2026-08-28 12:30:34.008089+02
706d6b92-9275-4cc6-a8d0-70f44a034448	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-register.delete	2026-08-28 12:30:34.008089+02
b6c531e4-3b65-47ed-bb40-f2f27dd67ae2	25425399-fa56-4ad5-b01a-297b18c41c86	purchase-register.approve	2026-08-28 12:30:34.008089+02
e1ce2a50-1fed-4db5-b98e-4eaa36fa025c	25425399-fa56-4ad5-b01a-297b18c41c86	sales-register.read	2026-08-28 12:30:34.008089+02
64fc7a7a-b744-47fa-a2aa-cc3a86007b57	25425399-fa56-4ad5-b01a-297b18c41c86	sales-register.create	2026-08-28 12:30:34.008089+02
0e89d3d8-66d5-49bf-9a65-46dd5cbf2d13	25425399-fa56-4ad5-b01a-297b18c41c86	sales-register.edit	2026-08-28 12:30:34.008089+02
fa0fe37d-3dc8-4bab-adff-b799f5e06084	25425399-fa56-4ad5-b01a-297b18c41c86	sales-register.delete	2026-08-28 12:30:34.008089+02
959fdd85-d2c3-4d33-bad3-57aaf818dd9e	25425399-fa56-4ad5-b01a-297b18c41c86	sales-register.approve	2026-08-28 12:30:34.008089+02
6f3a04de-632b-474c-95aa-ccc891494534	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-statement.read	2026-08-28 12:30:34.008089+02
2beff38c-954c-4b2b-85e2-8360bea1445d	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-statement.create	2026-08-28 12:30:34.008089+02
6a2511aa-b5b4-455a-bfce-b9aa4165c0b2	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-statement.edit	2026-08-28 12:30:34.008089+02
3e91cde9-6bd0-47b7-9614-dffa552272fd	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-statement.delete	2026-08-28 12:30:34.008089+02
1772af24-d49a-4ddc-8da0-50c20a5e4e3d	25425399-fa56-4ad5-b01a-297b18c41c86	supplier-statement.approve	2026-08-28 12:30:34.008089+02
c777a0a9-f5cc-489b-aed9-70dc7e7f6721	25425399-fa56-4ad5-b01a-297b18c41c86	customer-statement.read	2026-08-28 12:30:34.008089+02
2c9504b5-6630-4454-ae6f-4a58bc38adfa	25425399-fa56-4ad5-b01a-297b18c41c86	customer-statement.create	2026-08-28 12:30:34.008089+02
d868ec79-cd36-44bb-af7c-abdaa0d35134	25425399-fa56-4ad5-b01a-297b18c41c86	customer-statement.edit	2026-08-28 12:30:34.008089+02
b42c154c-12ff-4663-b765-79d5c39ba1a7	25425399-fa56-4ad5-b01a-297b18c41c86	customer-statement.delete	2026-08-28 12:30:34.008089+02
bffdf712-8f44-4a8d-a515-660be40f2841	25425399-fa56-4ad5-b01a-297b18c41c86	customer-statement.approve	2026-08-28 12:30:34.008089+02
6fa89144-f5ad-48a4-bb5f-66182fba4ca8	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance-report.read	2026-08-28 12:30:34.008089+02
57507cd1-9035-4e9d-a1f7-4fc103ca2227	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance-report.create	2026-08-28 12:30:34.008089+02
615c1431-ac54-48fd-b75e-75f43fecd4d8	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance-report.edit	2026-08-28 12:30:34.008089+02
5436f0e3-4df2-405c-b6ae-710773e42d5d	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance-report.delete	2026-08-28 12:30:34.008089+02
3e80ccce-4ad3-4642-ac13-11905936e58b	25425399-fa56-4ad5-b01a-297b18c41c86	labour-attendance-report.approve	2026-08-28 12:30:34.008089+02
2483d965-b26c-4494-b8f2-ff39ad8d0c64	25425399-fa56-4ad5-b01a-297b18c41c86	pending-dispatch.read	2026-08-28 12:30:34.008089+02
f6573ede-cfe4-4281-8bf7-132581b88fff	25425399-fa56-4ad5-b01a-297b18c41c86	pending-dispatch.create	2026-08-28 12:30:34.008089+02
52ffaad2-0ccc-47f8-839c-e524e8758f0b	25425399-fa56-4ad5-b01a-297b18c41c86	pending-dispatch.edit	2026-08-28 12:30:34.008089+02
2335aa47-632f-4c6e-9609-20219b3addcd	25425399-fa56-4ad5-b01a-297b18c41c86	pending-dispatch.delete	2026-08-28 12:30:34.008089+02
2aab2b0c-bbe2-423e-8eb2-708659ada523	25425399-fa56-4ad5-b01a-297b18c41c86	pending-dispatch.approve	2026-08-28 12:30:34.008089+02
82a9ea0e-8025-4a35-bacf-a18b7abbc4e7	25425399-fa56-4ad5-b01a-297b18c41c86	outstanding.read	2026-08-28 12:30:34.008089+02
74dfae70-2421-446a-951e-1baa4add9658	25425399-fa56-4ad5-b01a-297b18c41c86	outstanding.create	2026-08-28 12:30:34.008089+02
e8ebcfa3-956f-4c17-892c-916bceaa23bf	25425399-fa56-4ad5-b01a-297b18c41c86	outstanding.edit	2026-08-28 12:30:34.008089+02
ed95352a-c219-4352-8ba0-0cd590239f23	25425399-fa56-4ad5-b01a-297b18c41c86	outstanding.delete	2026-08-28 12:30:34.008089+02
a4734523-f49d-465f-b3e1-7092f9928d68	25425399-fa56-4ad5-b01a-297b18c41c86	outstanding.approve	2026-08-28 12:30:34.008089+02
0c6eaae3-eaf6-4c78-bea6-4196ac15a515	6d9d218f-3de8-40f4-8d0a-dcde32477d70	dashboard.read	2026-08-28 14:30:03.217179+02
b77739e4-3b4b-496d-b6b8-fbaaa707e8be	6d9d218f-3de8-40f4-8d0a-dcde32477d70	dashboard.create	2026-08-28 14:30:03.217179+02
17b22dac-c8bd-4482-b8c7-8b150f19afca	6d9d218f-3de8-40f4-8d0a-dcde32477d70	dashboard.edit	2026-08-28 14:30:03.217179+02
194064f2-f7b2-453d-9207-c91c724b828b	6d9d218f-3de8-40f4-8d0a-dcde32477d70	dashboard.delete	2026-08-28 14:30:03.217179+02
1ac070cb-53b5-44a9-8fb1-4cdeca16228c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	dashboard.approve	2026-08-28 14:30:03.217179+02
e6b24816-f00b-4cb4-9291-a2805c7d6636	6d9d218f-3de8-40f4-8d0a-dcde32477d70	organization.read	2026-08-28 14:30:03.217179+02
44e80bb6-dd40-47e4-8aa4-242649fc5b66	6d9d218f-3de8-40f4-8d0a-dcde32477d70	organization.create	2026-08-28 14:30:03.217179+02
2e1631c6-1101-4f4a-9cb4-a11b8f941119	6d9d218f-3de8-40f4-8d0a-dcde32477d70	organization.edit	2026-08-28 14:30:03.217179+02
7a3a9b36-4e16-4422-94df-a16593288c37	6d9d218f-3de8-40f4-8d0a-dcde32477d70	organization.delete	2026-08-28 14:30:03.217179+02
334ef3db-6803-42fa-9f7e-0ec11540cd99	6d9d218f-3de8-40f4-8d0a-dcde32477d70	organization.approve	2026-08-28 14:30:03.217179+02
9b890cbb-3f81-484d-a648-528ef6928ac0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	item.read	2026-08-28 14:30:03.217179+02
a247f39e-5d54-4710-8f87-d84e74712a45	6d9d218f-3de8-40f4-8d0a-dcde32477d70	item.create	2026-08-28 14:30:03.217179+02
eeb1a1dc-3131-482a-a10e-296f3df368b0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	item.edit	2026-08-28 14:30:03.217179+02
a4878c09-2107-4c33-9a19-8192058fbab5	6d9d218f-3de8-40f4-8d0a-dcde32477d70	item.delete	2026-08-28 14:30:03.217179+02
bcd96123-4948-4d70-b5fc-1bdb649cc6b3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	item.approve	2026-08-28 14:30:03.217179+02
bc705097-79a9-47b8-8709-d601c9d3eb75	6d9d218f-3de8-40f4-8d0a-dcde32477d70	gunnybag.read	2026-08-28 14:30:03.217179+02
a034f5f4-4f7d-4359-8dbd-b166b980951c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	gunnybag.create	2026-08-28 14:30:03.217179+02
7936302b-df86-4ca2-b5e8-f5c08dbeb36c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	gunnybag.edit	2026-08-28 14:30:03.217179+02
105bce4d-702e-4eaa-a9de-e27457b95ae9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	gunnybag.delete	2026-08-28 14:30:03.217179+02
c3af4a1a-ea7d-4e42-866b-1a2f15da65b9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	gunnybag.approve	2026-08-28 14:30:03.217179+02
c9365c75-38fe-4864-a17f-558186e6ef03	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier.read	2026-08-28 14:30:03.217179+02
316ee739-5264-4d41-ab50-239a4c9eb363	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier.create	2026-08-28 14:30:03.217179+02
15ec95ff-1f6f-4e13-9fc3-f21d7f0d9be6	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier.edit	2026-08-28 14:30:03.217179+02
d6d1f00f-071f-494c-af2a-fee6d3cde7a7	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier.delete	2026-08-28 14:30:03.217179+02
c7fff169-aec8-4c03-ad94-89ec744bae02	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier.approve	2026-08-28 14:30:03.217179+02
3cd17624-5d80-4a42-b14c-6cd377deaff8	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer.read	2026-08-28 14:30:03.217179+02
a8660967-2c91-44ab-9fd3-2b78ef990813	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer.create	2026-08-28 14:30:03.217179+02
0d45f0bc-a832-49cf-a496-1a4e0187db58	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer.edit	2026-08-28 14:30:03.217179+02
0c537c27-0887-4682-a1ca-c2ebf3d57c65	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer.delete	2026-08-28 14:30:03.217179+02
87559eb0-7c25-4d56-83b6-0f28da3646eb	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer.approve	2026-08-28 14:30:03.217179+02
d5fe80b0-4dcb-4983-919c-f7e6fe73df47	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour.read	2026-08-28 14:30:03.217179+02
e77ee67d-4331-4e86-a710-32571da23fa9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour.create	2026-08-28 14:30:03.217179+02
656b9181-8e94-463d-8dd0-bb01ef40d397	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour.edit	2026-08-28 14:30:03.217179+02
b44d8941-6b2b-41a1-8cfb-a9111bb3d9be	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour.delete	2026-08-28 14:30:03.217179+02
371c4ab3-f16b-4c79-8a5c-f96972fcdd4e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour.approve	2026-08-28 14:30:03.217179+02
3b3b4536-2131-4069-b105-4672807f12a4	6d9d218f-3de8-40f4-8d0a-dcde32477d70	bagpurchase.read	2026-08-28 14:30:03.217179+02
dd049c3c-58e3-49ca-bea2-ad7dad68771e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	bagpurchase.create	2026-08-28 14:30:03.217179+02
5e76337a-ec88-4c98-a811-1e9faf44ca9d	6d9d218f-3de8-40f4-8d0a-dcde32477d70	bagpurchase.edit	2026-08-28 14:30:03.217179+02
c43bfe55-afa0-4aa1-b866-e3e2f15538c3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	bagpurchase.delete	2026-08-28 14:30:03.217179+02
d1c8614c-de94-487b-bae4-47f44c4a2df0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	bagpurchase.approve	2026-08-28 14:30:03.217179+02
bc4a6253-b4ee-4fc7-b5ed-1effc680b064	6d9d218f-3de8-40f4-8d0a-dcde32477d70	roles.read	2026-08-28 14:30:03.217179+02
92f46a77-5aee-41fd-bb42-70420c26c9e9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	roles.create	2026-08-28 14:30:03.217179+02
239091c9-a8b9-4858-8a04-f55fa182e070	6d9d218f-3de8-40f4-8d0a-dcde32477d70	roles.edit	2026-08-28 14:30:03.217179+02
79ad9d84-7604-4380-813d-f5f75e8383ef	6d9d218f-3de8-40f4-8d0a-dcde32477d70	roles.delete	2026-08-28 14:30:03.217179+02
baecced5-f2d5-4cc2-bac5-124556950be8	6d9d218f-3de8-40f4-8d0a-dcde32477d70	roles.approve	2026-08-28 14:30:03.217179+02
f234760a-a90e-4f5c-91ba-f1c8f1e4e25e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	users.read	2026-08-28 14:30:03.217179+02
e4c85244-f302-4bf6-bdf8-99a48a23c4ba	6d9d218f-3de8-40f4-8d0a-dcde32477d70	users.create	2026-08-28 14:30:03.217179+02
0e5a07ce-0a9f-4335-a594-e493a968bad7	6d9d218f-3de8-40f4-8d0a-dcde32477d70	users.edit	2026-08-28 14:30:03.217179+02
ae86136d-a972-40dd-97f2-ed0df46b58d5	6d9d218f-3de8-40f4-8d0a-dcde32477d70	users.delete	2026-08-28 14:30:03.217179+02
828749b7-a47d-42a1-8517-2e50663efd76	6d9d218f-3de8-40f4-8d0a-dcde32477d70	users.approve	2026-08-28 14:30:03.217179+02
4b29fb77-46a9-43e5-96fb-3a8e2218969f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	user-permission.read	2026-08-28 14:30:03.217179+02
2b436250-769a-49d3-b802-76f8dd5a0451	6d9d218f-3de8-40f4-8d0a-dcde32477d70	user-permission.create	2026-08-28 14:30:03.217179+02
3ef5fa5e-b793-4c61-81e3-51d5d354663f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	user-permission.edit	2026-08-28 14:30:03.217179+02
b14edc08-8dcf-4e4c-8b2d-7061dc36194a	6d9d218f-3de8-40f4-8d0a-dcde32477d70	user-permission.delete	2026-08-28 14:30:03.217179+02
df3b6320-ee77-4f45-84ae-e477680a9add	6d9d218f-3de8-40f4-8d0a-dcde32477d70	user-permission.approve	2026-08-28 14:30:03.217179+02
b5a514bf-6c54-4c67-a25b-b8671886e82f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branches.read	2026-08-28 14:30:03.217179+02
39349358-c044-4661-81b8-18d9fbaef1aa	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branches.create	2026-08-28 14:30:03.217179+02
4eb0ca61-32f1-4e6b-8f18-6a9e4463be95	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branches.edit	2026-08-28 14:30:03.217179+02
2d3b2305-2974-46c8-97df-e9ff6ff9d01f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branches.delete	2026-08-28 14:30:03.217179+02
c769a211-cd01-4de7-9a50-8ef212dbcad9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branches.approve	2026-08-28 14:30:03.217179+02
1a807932-533e-4d4e-b0ff-5397b5fae1d3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branch-master.read	2026-08-28 14:30:03.217179+02
ab159714-708f-48e2-8f07-4795381b111c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branch-master.create	2026-08-28 14:30:03.217179+02
acc96aa5-a291-41c6-b81d-5c400f210c6f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branch-master.edit	2026-08-28 14:30:03.217179+02
90b5fb7f-7166-4a4f-a04f-509c82c40da7	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branch-master.delete	2026-08-28 14:30:03.217179+02
b07a1986-e61c-425d-b758-0e14ee343208	6d9d218f-3de8-40f4-8d0a-dcde32477d70	branch-master.approve	2026-08-28 14:30:03.217179+02
6587a1c9-2280-48d3-b8b2-e93e28afd45d	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-order.read	2026-08-28 14:30:03.217179+02
c951a2d1-9a7a-4aec-b0d5-07610eec8aff	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-order.create	2026-08-28 14:30:03.217179+02
c3422575-0f0b-42d3-bea3-9a4272d9a3bc	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-order.edit	2026-08-28 14:30:03.217179+02
99c5348b-89b3-4087-8185-a0aff75636b3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-order.delete	2026-08-28 14:30:03.217179+02
472bd08e-4f5f-4898-a3a8-e997dcf94ef0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-order.approve	2026-08-28 14:30:03.217179+02
be18aa04-811b-4a93-868f-ea0690e14632	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-invoice.read	2026-08-28 14:30:03.217179+02
70ba5fa2-7c1e-4396-8491-e6d7bd56bd31	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-invoice.create	2026-08-28 14:30:03.217179+02
01fd8a12-efd8-49d4-a1ee-750cb197e675	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-invoice.edit	2026-08-28 14:30:03.217179+02
b320ae89-c0eb-486a-b4c2-7519633a8f32	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-invoice.delete	2026-08-28 14:30:03.217179+02
6150847c-e5ee-4bbb-8598-03e6cd8bb5de	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-invoice.approve	2026-08-28 14:30:03.217179+02
5072798a-2fdb-4a1e-bb6c-fb749cbea464	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales.read	2026-08-28 14:30:03.217179+02
ba620eb0-2a5f-4731-bf5c-3918225afc06	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales.create	2026-08-28 14:30:03.217179+02
59812f26-8862-470e-ab11-837a08608fe3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales.edit	2026-08-28 14:30:03.217179+02
53a389dc-4577-45a5-b9b2-049cadc9a93b	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales.delete	2026-08-28 14:30:03.217179+02
bdef6d7f-5d95-42f1-a3b5-fae9f33d916d	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales.approve	2026-08-28 14:30:03.217179+02
7c834b36-6184-4800-ada0-5b44ec78656f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	loading-dispatch.read	2026-08-28 14:30:03.217179+02
aea09e5a-d6ff-4530-84fb-b72978d9e415	6d9d218f-3de8-40f4-8d0a-dcde32477d70	loading-dispatch.create	2026-08-28 14:30:03.217179+02
e6d6c131-bebf-47ad-96ca-05abc4aead78	6d9d218f-3de8-40f4-8d0a-dcde32477d70	loading-dispatch.edit	2026-08-28 14:30:03.217179+02
34387ff6-b01c-45eb-af92-e27d9d8111a0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	loading-dispatch.delete	2026-08-28 14:30:03.217179+02
fede0dd7-3652-4c27-a2e1-cda15c8d0860	6d9d218f-3de8-40f4-8d0a-dcde32477d70	loading-dispatch.approve	2026-08-28 14:30:03.217179+02
72c35ce9-965a-4bbb-afc2-e9c88cf0a4de	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-receipt.read	2026-08-28 14:30:03.217179+02
4d54ae92-5a28-44fc-9e04-415577b4ae9d	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-receipt.create	2026-08-28 14:30:03.217179+02
c2a83382-2bd3-49d3-ba3c-344c6d480a5e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-receipt.edit	2026-08-28 14:30:03.217179+02
f531ebcd-a8c2-4c95-922c-37f372d440b3	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-receipt.delete	2026-08-28 14:30:03.217179+02
9d19dbc7-3069-457d-b883-1c274ce3385e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-receipt.approve	2026-08-28 14:30:03.217179+02
0347e571-ad90-4956-9ffc-8187a99bdd82	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-payment.read	2026-08-28 14:30:03.217179+02
88183f79-cc23-4175-911e-a7e5b30113d9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-payment.create	2026-08-28 14:30:03.217179+02
5d15603e-1578-4fe6-9410-557df606b96c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-payment.edit	2026-08-28 14:30:03.217179+02
c20bd665-f7a0-4e72-aae8-4a07b4aa0a88	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-payment.delete	2026-08-28 14:30:03.217179+02
b6cc116b-bab4-4cf9-aa92-82d5061be0d8	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-payment.approve	2026-08-28 14:30:03.217179+02
f1ded6a9-6ccd-4a66-9760-4ffb35beff87	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance.read	2026-08-28 14:30:03.217179+02
a1589e8a-763d-4441-b45a-ebf727f85922	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance.create	2026-08-28 14:30:03.217179+02
4ccb6dd2-81be-4f32-be47-8b0b26832045	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance.edit	2026-08-28 14:30:03.217179+02
1336a5d7-4c54-4709-96df-d930624957a0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance.delete	2026-08-28 14:30:03.217179+02
bfc7993e-dabd-40e5-990a-59ae75065aa5	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance.approve	2026-08-28 14:30:03.217179+02
ee807230-c1d7-44f4-801e-bce5c1bd9db4	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-register.read	2026-08-28 14:30:03.217179+02
733dfcfb-dc63-4f50-81f9-f41dd38cff93	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-register.create	2026-08-28 14:30:03.217179+02
5911944a-1d05-4074-8cbf-a791b7918c04	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-register.edit	2026-08-28 14:30:03.217179+02
52108138-dae2-4f8e-9293-8361ef584388	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-register.delete	2026-08-28 14:30:03.217179+02
5e1962f3-e6fc-4044-916d-51aba1d09fd0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	purchase-register.approve	2026-08-28 14:30:03.217179+02
970561e6-2f82-4a1c-917a-308c94b4a938	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales-register.read	2026-08-28 14:30:03.217179+02
7db3c253-5278-43b1-b8df-62f701d3583f	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales-register.create	2026-08-28 14:30:03.217179+02
b4eddfaa-8a84-4a5a-90b7-53b48559c951	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales-register.edit	2026-08-28 14:30:03.217179+02
de38c716-0200-41c8-9d4e-54ecbf9e827c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales-register.delete	2026-08-28 14:30:03.217179+02
4a111b76-3145-48b9-8f53-4c7a21ab51c6	6d9d218f-3de8-40f4-8d0a-dcde32477d70	sales-register.approve	2026-08-28 14:30:03.217179+02
32775750-4419-465c-8cae-6264c9e07093	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-statement.read	2026-08-28 14:30:03.217179+02
c21924d6-8edf-40ff-89d0-0377692a0e5e	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-statement.create	2026-08-28 14:30:03.217179+02
f2116812-ba04-4886-92f4-e48450b63778	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-statement.edit	2026-08-28 14:30:03.217179+02
34617fae-df06-434c-b0f5-1a5691d662b0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-statement.delete	2026-08-28 14:30:03.217179+02
9db8e16a-7f83-4072-a48b-8767af7a477b	6d9d218f-3de8-40f4-8d0a-dcde32477d70	supplier-statement.approve	2026-08-28 14:30:03.217179+02
5a80b783-e1b2-4003-8e29-071b8a8c1d23	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-statement.read	2026-08-28 14:30:03.217179+02
75f6d4ba-b5a9-4166-a31d-dea3e1c7a065	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-statement.create	2026-08-28 14:30:03.217179+02
b0b7cf0c-030b-42e6-a8f5-91532b961edb	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-statement.edit	2026-08-28 14:30:03.217179+02
2f0a1abc-c0bc-4dc6-bd58-fec117a0e42c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-statement.delete	2026-08-28 14:30:03.217179+02
aca8c3e3-4667-45c4-a40f-24ef8e2944ea	6d9d218f-3de8-40f4-8d0a-dcde32477d70	customer-statement.approve	2026-08-28 14:30:03.217179+02
5690b483-07ec-4bdc-b323-a7c463c217fa	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance-report.read	2026-08-28 14:30:03.217179+02
d314b0fc-f177-4514-8c53-75de4807b9db	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance-report.create	2026-08-28 14:30:03.217179+02
65f8baa9-0629-4548-91a2-b1e6e95a325c	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance-report.edit	2026-08-28 14:30:03.217179+02
dd89dec6-c449-44cc-9501-7a7195eb6587	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance-report.delete	2026-08-28 14:30:03.217179+02
ff947786-4468-4d6a-b9c0-aa018b98c8c0	6d9d218f-3de8-40f4-8d0a-dcde32477d70	labour-attendance-report.approve	2026-08-28 14:30:03.217179+02
1e14fc45-403f-4ddb-b677-608a278b189b	6d9d218f-3de8-40f4-8d0a-dcde32477d70	pending-dispatch.read	2026-08-28 14:30:03.217179+02
bdbcd4c8-ec2c-40c8-a43a-f3555164b83a	6d9d218f-3de8-40f4-8d0a-dcde32477d70	pending-dispatch.create	2026-08-28 14:30:03.217179+02
f4d11eee-c5b7-4d1d-b2d7-360db5767d76	6d9d218f-3de8-40f4-8d0a-dcde32477d70	pending-dispatch.edit	2026-08-28 14:30:03.217179+02
02d0e7d7-debe-4ec1-83b9-cdce832c2633	6d9d218f-3de8-40f4-8d0a-dcde32477d70	pending-dispatch.delete	2026-08-28 14:30:03.217179+02
ec5a64cb-8a25-4d19-ad0f-c0c3d4ab8b97	6d9d218f-3de8-40f4-8d0a-dcde32477d70	pending-dispatch.approve	2026-08-28 14:30:03.217179+02
2c7d7dcf-8186-4f24-a370-34a46b091f92	6d9d218f-3de8-40f4-8d0a-dcde32477d70	outstanding.read	2026-08-28 14:30:03.217179+02
aad44f7e-9e97-44d4-956f-133c0a7e8513	6d9d218f-3de8-40f4-8d0a-dcde32477d70	outstanding.create	2026-08-28 14:30:03.217179+02
e488387d-3d29-4920-8221-a2532f0f3d25	6d9d218f-3de8-40f4-8d0a-dcde32477d70	outstanding.edit	2026-08-28 14:30:03.217179+02
04c5b2f8-0fec-4474-bd21-2e0fe43c7de9	6d9d218f-3de8-40f4-8d0a-dcde32477d70	outstanding.delete	2026-08-28 14:30:03.217179+02
c28826cd-111d-49f5-95ac-36300738d267	6d9d218f-3de8-40f4-8d0a-dcde32477d70	outstanding.approve	2026-08-28 14:30:03.217179+02
8e116d8c-7613-46e0-9470-1e307826cf33	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	dashboard.read	2026-09-01 07:12:49.085266+02
f3013236-270f-4c34-8cbf-1f57bd8b1c76	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	dashboard.create	2026-09-01 07:12:49.085266+02
fbc6e764-e1ab-46c7-97b5-d26ffdc82088	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	dashboard.edit	2026-09-01 07:12:49.085266+02
a20ef099-3083-4f8e-84b2-06689232ab1e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	dashboard.delete	2026-09-01 07:12:49.085266+02
71bae715-f276-4482-bb4a-726315acc92f	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	dashboard.approve	2026-09-01 07:12:49.085266+02
ee96951e-f17c-4123-a92b-262c69973b40	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	organization.read	2026-09-01 07:12:49.085266+02
675090cf-1aa9-481f-8967-d295ddfe55f7	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	organization.create	2026-09-01 07:12:49.085266+02
41c400b3-98bb-4960-a9c2-cfa34405bd1f	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	organization.edit	2026-09-01 07:12:49.085266+02
7bc1ce0b-39f6-4058-8145-88ef98e970be	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	organization.delete	2026-09-01 07:12:49.085266+02
d26e8199-3cf1-4531-91f1-29bce701bd08	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	organization.approve	2026-09-01 07:12:49.085266+02
6c794379-a304-4240-9d4c-8ed5bcdb241f	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	item.read	2026-09-01 07:12:49.085266+02
28caab96-0701-4656-9719-46aa39d9de35	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	item.create	2026-09-01 07:12:49.085266+02
4a993490-1d03-48a8-8251-a83edb6f53da	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	item.edit	2026-09-01 07:12:49.085266+02
3cf2a3dc-b523-4674-a5ed-63c3191cd5bb	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	item.delete	2026-09-01 07:12:49.085266+02
7a366412-e76c-4b36-95e9-bcfe1d404f1e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	item.approve	2026-09-01 07:12:49.085266+02
97924863-e7ae-4d52-b567-d3b4edd51296	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	gunnybag.read	2026-09-01 07:12:49.085266+02
8a990210-0605-4df4-92a7-b0080ab11f1e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	gunnybag.create	2026-09-01 07:12:49.085266+02
4e2eab92-7195-44b5-9ca0-714dd41d9fb3	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	gunnybag.edit	2026-09-01 07:12:49.085266+02
b7b8ab54-8f97-470f-a81c-818dd9f428f9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	gunnybag.delete	2026-09-01 07:12:49.085266+02
13e2edab-11bb-4f77-9e53-081b40b840d7	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	gunnybag.approve	2026-09-01 07:12:49.085266+02
f41c7889-2bbe-47e7-a204-eadf6a567722	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier.read	2026-09-01 07:12:49.085266+02
b4383b87-6c5c-4e29-962f-06259fef25be	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier.create	2026-09-01 07:12:49.085266+02
2358c28e-15e5-4136-8a58-623e1da2ab6d	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier.edit	2026-09-01 07:12:49.085266+02
af554537-d01b-4128-b4d0-5a64a5448f71	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier.delete	2026-09-01 07:12:49.085266+02
d5a490d9-9a5a-4fe2-b42e-7c16b3715934	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier.approve	2026-09-01 07:12:49.085266+02
30862278-eae6-4622-a819-06d475e68046	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer.read	2026-09-01 07:12:49.085266+02
83ec0701-adef-467f-931e-56c4cca193a8	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer.create	2026-09-01 07:12:49.085266+02
ba2cf355-ea65-4883-83ad-5208476aeca4	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer.edit	2026-09-01 07:12:49.085266+02
1b7876de-37fa-496b-9406-b7e6af44c26e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer.delete	2026-09-01 07:12:49.085266+02
6d3e742a-406a-4a9b-9041-caa3bdd45973	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer.approve	2026-09-01 07:12:49.085266+02
a7fb4b4a-f240-4164-93da-a05b37bf8eef	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour.read	2026-09-01 07:12:49.085266+02
9586b894-415e-46d1-a344-2328b7e63beb	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour.create	2026-09-01 07:12:49.085266+02
0f633a7b-0c94-4ebc-a161-0900de532671	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour.edit	2026-09-01 07:12:49.085266+02
0702d7cd-37d6-400e-b046-627956b72d08	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour.delete	2026-09-01 07:12:49.085266+02
1b6899e8-a9c8-4fd5-bdd1-6a5001f6b3d9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour.approve	2026-09-01 07:12:49.085266+02
95ea1c85-c916-4dc1-899c-53f78041e7ec	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	bagpurchase.read	2026-09-01 07:12:49.085266+02
70318e15-7afd-4eab-a085-5e3a241240b9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	bagpurchase.create	2026-09-01 07:12:49.085266+02
7cec0177-9522-4ef3-bffe-4d6757e6ee96	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	bagpurchase.edit	2026-09-01 07:12:49.085266+02
347f6f8e-b740-45b5-99a1-ed7e816aab61	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	bagpurchase.delete	2026-09-01 07:12:49.085266+02
f2e5a7b1-94dd-4f26-811f-d019da3ae76e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	bagpurchase.approve	2026-09-01 07:12:49.085266+02
a33064a4-0480-4128-b895-20ed95793e14	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	roles.read	2026-09-01 07:12:49.085266+02
a574fe6b-bfd7-42e1-88eb-e8f8a1cf8d84	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	roles.create	2026-09-01 07:12:49.085266+02
41383cb4-8978-4b1f-a7ba-079a260c86c5	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	roles.edit	2026-09-01 07:12:49.085266+02
60b2f969-4e7a-4e23-ac73-3d603efe7b5b	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	roles.delete	2026-09-01 07:12:49.085266+02
a77847db-a13b-4edc-9695-3c8e6a086c28	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	roles.approve	2026-09-01 07:12:49.085266+02
0d8d64b8-61d9-428e-9985-ef5d3508d73e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	users.read	2026-09-01 07:12:49.085266+02
c910a433-4bc7-4c73-9254-a0d5973652c4	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	users.create	2026-09-01 07:12:49.085266+02
13554c60-ef95-4ef1-b460-f12bf7780e3a	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	users.edit	2026-09-01 07:12:49.085266+02
3ce84a52-e3e2-4400-a66e-acc141d9c9b0	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	users.delete	2026-09-01 07:12:49.085266+02
6723ed02-0ebc-44d9-85c7-6bff6a04a911	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	users.approve	2026-09-01 07:12:49.085266+02
7cb5c9eb-e100-4d1b-836f-73aef842a0b6	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	user-permission.read	2026-09-01 07:12:49.085266+02
0f453730-4ed2-4dbb-9377-e7db4af35122	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	user-permission.create	2026-09-01 07:12:49.085266+02
8cdc699b-2887-405b-a026-b87529792852	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	user-permission.edit	2026-09-01 07:12:49.085266+02
82075a0a-2fc8-42c4-9694-d930eb4625ee	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	user-permission.delete	2026-09-01 07:12:49.085266+02
e52a0405-6a40-4177-ab44-ebaf7d0d66db	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	user-permission.approve	2026-09-01 07:12:49.085266+02
d3f344e4-b312-4d24-bcc0-2d9398234361	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branches.read	2026-09-01 07:12:49.085266+02
29c9fe61-d4e4-40b4-84a9-f5618f75ff21	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branches.create	2026-09-01 07:12:49.085266+02
fcb4d706-4740-4e1a-a709-ad46da4c62b9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branches.edit	2026-09-01 07:12:49.085266+02
dffcab7c-dafa-4b78-b937-46e26aa70595	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branches.delete	2026-09-01 07:12:49.085266+02
281b8628-cd7d-4ab6-b55a-0163a79f0d72	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branches.approve	2026-09-01 07:12:49.085266+02
3813f5a1-9737-4b7c-9578-a03c2f0fd287	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branch-master.read	2026-09-01 07:12:49.085266+02
472c1d07-4865-4d62-9c24-5bb3a94704eb	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branch-master.create	2026-09-01 07:12:49.085266+02
6c14401a-33e2-4f2c-b859-0e518c1bcc19	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branch-master.edit	2026-09-01 07:12:49.085266+02
214d5ec5-d3ba-4266-84f6-cd271ff5a2fc	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branch-master.delete	2026-09-01 07:12:49.085266+02
4a4c1b4d-4d46-4e34-b448-e5ceb868c553	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	branch-master.approve	2026-09-01 07:12:49.085266+02
2afd9cf7-dfd5-4f42-929e-50e8b7a5a0e0	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-order.read	2026-09-01 07:12:49.085266+02
8accf2f9-e450-4e4d-8ef4-a68ae8bd5f09	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-order.create	2026-09-01 07:12:49.085266+02
a93c2456-e3cb-4328-bf42-85f3060e98a8	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-order.edit	2026-09-01 07:12:49.085266+02
6ea99814-1e7f-41dd-9fba-d170a72d9681	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-order.delete	2026-09-01 07:12:49.085266+02
753c679e-2647-4562-a3c9-9089f6659180	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-order.approve	2026-09-01 07:12:49.085266+02
bfca2172-9e32-43ef-a490-16d6a7fae7f6	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-invoice.read	2026-09-01 07:12:49.085266+02
cedf1cde-530f-4b22-8626-024f4b5be511	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-invoice.create	2026-09-01 07:12:49.085266+02
a39b520e-3f0d-40a4-8016-136c8f613244	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-invoice.edit	2026-09-01 07:12:49.085266+02
bfabacfc-c212-4de8-9716-fa0d050eb677	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-invoice.delete	2026-09-01 07:12:49.085266+02
4b8ab23e-bf46-4faf-b860-5652e1dac746	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-invoice.approve	2026-09-01 07:12:49.085266+02
3e89c83b-f303-4e5e-9507-78487d2746dd	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales.read	2026-09-01 07:12:49.085266+02
852bbddb-2880-4e40-a67e-6e5e15d959d9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales.create	2026-09-01 07:12:49.085266+02
76d94173-5a4e-4b4b-8589-cd4610f37587	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales.edit	2026-09-01 07:12:49.085266+02
ca68342d-d221-4820-944a-55490f55c072	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales.delete	2026-09-01 07:12:49.085266+02
f726522d-13df-4e80-98fa-8ed58e5c1e69	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales.approve	2026-09-01 07:12:49.085266+02
612a21a4-7d4d-430a-87e3-5b962ab4f772	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	loading-dispatch.read	2026-09-01 07:12:49.085266+02
8922686f-6b58-4ab2-a226-10860ef66682	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	loading-dispatch.create	2026-09-01 07:12:49.085266+02
e4e80ad5-9e3a-4464-b3de-6b2b875cdbda	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	loading-dispatch.edit	2026-09-01 07:12:49.085266+02
2bce3d95-b536-4e75-a35f-d0e74c1a6f0e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	loading-dispatch.delete	2026-09-01 07:12:49.085266+02
63c7278b-9f16-40ab-a107-1e2a72dcbadb	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	loading-dispatch.approve	2026-09-01 07:12:49.085266+02
c274f101-b1bf-47d7-a31f-b5bd88e9d40c	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-receipt.read	2026-09-01 07:12:49.085266+02
f6999824-977a-46fd-8b08-772fc04aba92	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-receipt.create	2026-09-01 07:12:49.085266+02
f6c8f394-e781-4793-8310-f0901785885d	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-receipt.edit	2026-09-01 07:12:49.085266+02
07003fb3-ec49-4f86-9e8f-ecdab0f87be1	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-receipt.delete	2026-09-01 07:12:49.085266+02
50d59a40-a516-428e-a44c-08606b51e51a	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-receipt.approve	2026-09-01 07:12:49.085266+02
a6165b10-b4aa-4d6d-b021-2eccc0f13b41	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-payment.read	2026-09-01 07:12:49.085266+02
ec9a0803-788a-4bd0-ad7c-62ff2a20f1f3	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-payment.create	2026-09-01 07:12:49.085266+02
46f82438-92e5-4762-8b14-08e217c420bb	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-payment.edit	2026-09-01 07:12:49.085266+02
3777e449-785b-4e01-8256-0220abc95944	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-payment.delete	2026-09-01 07:12:49.085266+02
7a02bcab-1006-46f1-95af-96d45d41dcc8	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-payment.approve	2026-09-01 07:12:49.085266+02
22e48bae-5d82-4f9a-960f-f8c2b9ae2418	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance.read	2026-09-01 07:12:49.085266+02
bb6dd4fc-7ba3-4000-8784-c6ca2d662e3e	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance.create	2026-09-01 07:12:49.085266+02
370be27f-f232-4318-9b84-7e2ba8dfb353	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance.edit	2026-09-01 07:12:49.085266+02
a87daa9b-683a-4f6b-bc87-8eb68506a200	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance.delete	2026-09-01 07:12:49.085266+02
bee93aec-3026-457d-84d9-f938efe41136	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance.approve	2026-09-01 07:12:49.085266+02
a9ecf3c2-5a72-4607-a230-c5c510fd736d	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-register.read	2026-09-01 07:12:49.085266+02
b61b3a16-409f-466c-b792-e57611fa6605	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-register.create	2026-09-01 07:12:49.085266+02
3e1ace1e-80c7-4db5-aea3-4680b98b9ecd	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-register.edit	2026-09-01 07:12:49.085266+02
fa581668-078b-4afc-919e-eea98e02d38d	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-register.delete	2026-09-01 07:12:49.085266+02
c737f852-dbec-4147-bd0a-a77e8ca374ef	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	purchase-register.approve	2026-09-01 07:12:49.085266+02
4796d1d0-5142-4662-b3f9-e03474f8118f	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales-register.read	2026-09-01 07:12:49.085266+02
981d94d3-34a6-4a62-a34e-da33107471a7	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales-register.create	2026-09-01 07:12:49.085266+02
1a399382-0481-429c-afa7-e757f9f0e322	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales-register.edit	2026-09-01 07:12:49.085266+02
0dd6972f-dfa2-4c5d-880c-b3cc0660bcea	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales-register.delete	2026-09-01 07:12:49.085266+02
692e7d11-9734-49cc-a7e4-75a87710fa8a	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	sales-register.approve	2026-09-01 07:12:49.085266+02
abe99321-892f-4820-aeb7-930ee9a80999	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-statement.read	2026-09-01 07:12:49.085266+02
011c37d8-4aa2-493a-8fef-592d354041d9	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-statement.create	2026-09-01 07:12:49.085266+02
008c26bc-90c7-4012-a111-5084312313d7	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-statement.edit	2026-09-01 07:12:49.085266+02
bf00961d-9b6e-45e0-b30c-a24d2d60e7ca	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-statement.delete	2026-09-01 07:12:49.085266+02
2191248e-797f-4a1d-a61d-e957383d683b	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	supplier-statement.approve	2026-09-01 07:12:49.085266+02
0cb511b7-33f7-4b9d-b00f-3bad2a530eb8	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-statement.read	2026-09-01 07:12:49.085266+02
901faecc-0370-4bda-8387-e41c6c546f4c	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-statement.create	2026-09-01 07:12:49.085266+02
e14d399b-a03b-4266-b689-2fa9601db166	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-statement.edit	2026-09-01 07:12:49.085266+02
9ca25906-70c0-43cd-92cf-3e009605a5b1	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-statement.delete	2026-09-01 07:12:49.085266+02
2ba60713-b6a6-478b-a366-9b2861c23265	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	customer-statement.approve	2026-09-01 07:12:49.085266+02
701fad62-28a5-4222-bd51-5bc86199c818	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance-report.read	2026-09-01 07:12:49.085266+02
e557233a-bef2-424a-a9d1-6ff77ba4c513	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance-report.create	2026-09-01 07:12:49.085266+02
cfcd5850-14f3-4845-bb12-c60ab53df862	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance-report.edit	2026-09-01 07:12:49.085266+02
f5aeba4b-672a-4826-9ac2-e2f6b798e562	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance-report.delete	2026-09-01 07:12:49.085266+02
6bf1d48e-ff24-4a99-92f3-a210096d6638	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	labour-attendance-report.approve	2026-09-01 07:12:49.085266+02
6f2effe0-521e-4dee-a62a-192c3667c0bf	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	pending-dispatch.read	2026-09-01 07:12:49.085266+02
022ecc74-29bd-4b50-8ec3-0f1817642db6	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	pending-dispatch.create	2026-09-01 07:12:49.085266+02
fe79408a-b7ee-485f-ade0-887aea8fb4f5	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	pending-dispatch.edit	2026-09-01 07:12:49.085266+02
e11f1d83-9d62-4315-a5ca-da15966f1316	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	pending-dispatch.delete	2026-09-01 07:12:49.085266+02
7d4d68dd-1c2c-4a3b-a1ca-eafd8c7800a2	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	pending-dispatch.approve	2026-09-01 07:12:49.085266+02
3a982230-fcc3-43d9-8234-d7f40bf68d75	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	outstanding.read	2026-09-01 07:12:49.085266+02
3b4437d5-7658-401b-b9c5-44ae29947a6b	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	outstanding.create	2026-09-01 07:12:49.085266+02
921e6d35-29e8-4002-bd64-d3eb21fa53ac	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	outstanding.edit	2026-09-01 07:12:49.085266+02
ab23b509-fb16-4919-8fda-54df9a8de259	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	outstanding.delete	2026-09-01 07:12:49.085266+02
74cdb98a-1cbb-49ca-be93-c091da8305cd	211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	outstanding.approve	2026-09-01 07:12:49.085266+02
6b948ffe-6e16-4e9c-b912-8b8a20a57183	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	dashboard.read	2026-09-01 08:11:37.901273+02
da051e64-df66-428a-b8c5-b10558df444a	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	dashboard.create	2026-09-01 08:11:37.901273+02
c4cd4341-11d4-445a-af2c-c275c81c1314	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	dashboard.edit	2026-09-01 08:11:37.901273+02
ebda9549-5045-4451-be8b-d3ac615d4966	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	dashboard.delete	2026-09-01 08:11:37.901273+02
bbcd7d1b-4dfa-4316-8ebf-751750782900	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	dashboard.approve	2026-09-01 08:11:37.901273+02
0c9f4f4d-3be6-46fe-ba3f-fcbfcb5c5cb1	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	organization.read	2026-09-01 08:11:37.901273+02
dc0c8f02-de57-45dc-a43b-d0af865d0cd9	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	organization.create	2026-09-01 08:11:37.901273+02
7294e826-0424-43d6-bef1-7130a4dfacf9	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	organization.edit	2026-09-01 08:11:37.901273+02
7a15e614-db7c-4a16-90ca-f416d0a9ac2e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	organization.delete	2026-09-01 08:11:37.901273+02
dedcd8da-4088-426b-b465-6e60c9e16bc4	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	organization.approve	2026-09-01 08:11:37.901273+02
385f0dfd-b31a-4caf-ad01-aa65452ce770	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	item.read	2026-09-01 08:11:37.901273+02
539cf330-0587-4518-94a0-7aa83d295fcd	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	item.create	2026-09-01 08:11:37.901273+02
0999cb5c-aac1-4c74-8192-1666720c9a75	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	item.edit	2026-09-01 08:11:37.901273+02
520373d4-996d-46ce-bbe1-a3e2862d2299	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	item.delete	2026-09-01 08:11:37.901273+02
0c83867c-0b62-4ca7-8849-4dd48598de51	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	item.approve	2026-09-01 08:11:37.901273+02
0bb8d8a9-e9d3-47fc-9911-81d753d25bae	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	gunnybag.read	2026-09-01 08:11:37.901273+02
f2b4ab08-c79c-4792-a1ce-7505920e96c3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	gunnybag.create	2026-09-01 08:11:37.901273+02
ce8e0ca8-ba4b-4511-9011-ed6eaf864fb6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	gunnybag.edit	2026-09-01 08:11:37.901273+02
9ace59bf-0353-48f3-8d36-cb0cba9092ba	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	gunnybag.delete	2026-09-01 08:11:37.901273+02
f6481e5d-bf1d-4d39-b01a-af5f6e12fa21	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	gunnybag.approve	2026-09-01 08:11:37.901273+02
f8dc5764-4326-4670-8e2d-8407334881af	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier.read	2026-09-01 08:11:37.901273+02
ec1be153-30fe-4eef-88a1-cd87be9ce92d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier.create	2026-09-01 08:11:37.901273+02
6a9a9a6c-e429-41e2-9b15-8ef2fd89dbbe	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier.edit	2026-09-01 08:11:37.901273+02
2209f480-1e13-4fff-b948-83fd2bfaeb14	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier.delete	2026-09-01 08:11:37.901273+02
475987ac-fea3-4446-8222-acbde94f72a0	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier.approve	2026-09-01 08:11:37.901273+02
d579434c-d8c5-43df-8598-2aa26a99868e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer.read	2026-09-01 08:11:37.901273+02
14d50b3f-ac98-4bd7-b748-b3361eded71f	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer.create	2026-09-01 08:11:37.901273+02
df4ed3e5-4d1e-44d4-9277-5b9d922c3d44	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer.edit	2026-09-01 08:11:37.901273+02
06502623-dd48-45a1-aa4e-3499852320cb	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer.delete	2026-09-01 08:11:37.901273+02
29102134-4b19-4513-801e-73e8000b8182	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer.approve	2026-09-01 08:11:37.901273+02
141e2225-14db-4344-85ef-f7fbd4922988	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour.read	2026-09-01 08:11:37.901273+02
e81d5583-6a16-43c6-91e4-1b942639b613	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour.create	2026-09-01 08:11:37.901273+02
beb0131d-650e-4743-b097-081b880ae669	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour.edit	2026-09-01 08:11:37.901273+02
d217ed5a-2dac-430c-ace2-a20c13afc7b2	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour.delete	2026-09-01 08:11:37.901273+02
48732d38-8bbb-4a05-a01d-b4bae55340be	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour.approve	2026-09-01 08:11:37.901273+02
2d8dcf50-aaed-4864-a62b-d909a4eb3db3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	bagpurchase.read	2026-09-01 08:11:37.901273+02
57e5a05b-587e-4967-a6e4-e29527d73baa	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	bagpurchase.create	2026-09-01 08:11:37.901273+02
c2025972-a394-44d9-83d8-f15821b963fb	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	bagpurchase.edit	2026-09-01 08:11:37.901273+02
a223d9d3-c507-4118-921b-a6cd394a4383	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	bagpurchase.delete	2026-09-01 08:11:37.901273+02
755baca8-82b9-41ed-8b79-9a47466f3f7c	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	bagpurchase.approve	2026-09-01 08:11:37.901273+02
6d04d232-3de3-4d81-a25c-1b0f126c0141	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	roles.read	2026-09-01 08:11:37.901273+02
8c7fbd06-ca6a-4eda-aa5a-1c69425ddffb	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	roles.create	2026-09-01 08:11:37.901273+02
c8ab120a-2cf0-4519-bd8b-f4359cbeea70	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	roles.edit	2026-09-01 08:11:37.901273+02
483dbea3-9698-4893-96ca-045a58cb1bb8	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	roles.delete	2026-09-01 08:11:37.901273+02
7ac13af1-c7ee-4aa4-aa5f-9f8a672b5dde	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	roles.approve	2026-09-01 08:11:37.901273+02
50ca6448-5b85-4176-b93e-a0f51015bf8e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	users.read	2026-09-01 08:11:37.901273+02
3c52378f-a22e-4ce4-8937-3939b01c0b9f	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	users.create	2026-09-01 08:11:37.901273+02
02ff609c-da4d-4793-aa1d-1e19d9c3b41d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	users.edit	2026-09-01 08:11:37.901273+02
c290f5a0-2cf6-4e2e-9cea-52bc009a6620	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	users.delete	2026-09-01 08:11:37.901273+02
9efe623e-5906-437e-ae64-96e9c0072f38	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	users.approve	2026-09-01 08:11:37.901273+02
239adc8e-3e5b-4f73-b58d-ed3519607dc6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	user-permission.read	2026-09-01 08:11:37.901273+02
83a93cc1-d59a-45c6-8d70-2a10f3053c40	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	user-permission.create	2026-09-01 08:11:37.901273+02
0eb287ee-8b41-4644-829b-6759c87837a6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	user-permission.edit	2026-09-01 08:11:37.901273+02
3ac16773-c3a6-41ef-90b3-3babb10929f8	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	user-permission.delete	2026-09-01 08:11:37.901273+02
87e19b7f-e88c-4b09-90e6-22c73e7eaab8	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	user-permission.approve	2026-09-01 08:11:37.901273+02
3ce5d824-3d9c-432a-876d-343e01fb1522	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branches.read	2026-09-01 08:11:37.901273+02
203d3985-85a6-41a2-a738-d2eb44a7a2b3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branches.create	2026-09-01 08:11:37.901273+02
63b0536e-17e1-4f6e-bed1-47e63db57723	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branches.edit	2026-09-01 08:11:37.901273+02
409cec4b-8676-43ef-9667-9879efe804b1	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branches.delete	2026-09-01 08:11:37.901273+02
7bb91c7a-6f4f-4902-a031-bb922baa5d01	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branches.approve	2026-09-01 08:11:37.901273+02
1da135aa-f736-4d8a-9264-ba56ed8c1e4e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branch-master.read	2026-09-01 08:11:37.901273+02
8f43cd18-45e1-4f0e-8cae-9080793468d5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branch-master.create	2026-09-01 08:11:37.901273+02
135b7b50-938c-41ba-9260-c96d182db7ea	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branch-master.edit	2026-09-01 08:11:37.901273+02
928276bf-b35c-4985-9ef9-e80900521f06	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branch-master.delete	2026-09-01 08:11:37.901273+02
d6b8aade-e601-4e99-84a0-d4179264f1e3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	branch-master.approve	2026-09-01 08:11:37.901273+02
797d0f98-29d7-495d-a9c4-454dc592d6c5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-order.read	2026-09-01 08:11:37.901273+02
60c160cb-057e-4d3a-b0b2-38ede3f310a2	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-order.create	2026-09-01 08:11:37.901273+02
54dac81f-528c-49c2-bd9f-720a9ed7e777	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-order.edit	2026-09-01 08:11:37.901273+02
e135c616-d8cc-4d88-9b82-e5eae1244810	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-order.delete	2026-09-01 08:11:37.901273+02
628c5a0d-a8f6-4d2c-a51a-1aa98d24e1ba	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-order.approve	2026-09-01 08:11:37.901273+02
2199ba63-ef97-4b6f-b7fe-5bfba3cf0106	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-invoice.read	2026-09-01 08:11:37.901273+02
54a3f806-b20d-43f7-8848-d12c1bc9de36	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-invoice.create	2026-09-01 08:11:37.901273+02
37d130b9-fcc8-42ed-8b47-86d75a71c681	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-invoice.edit	2026-09-01 08:11:37.901273+02
fc99c5ca-182e-451c-a818-18c2f612f556	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-invoice.delete	2026-09-01 08:11:37.901273+02
6990ebda-3e01-42c4-85bd-225e5bf3037a	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-invoice.approve	2026-09-01 08:11:37.901273+02
b9849c5b-cadc-4662-98e2-1299849854e5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales.read	2026-09-01 08:11:37.901273+02
01c4b07e-a662-4a72-ad89-30225037bbc6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales.create	2026-09-01 08:11:37.901273+02
22a3829b-add5-40ee-85fd-94b7c0254edd	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales.edit	2026-09-01 08:11:37.901273+02
9fb5c113-b029-453e-8182-6771f7cc2cf7	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales.delete	2026-09-01 08:11:37.901273+02
43447727-5aa4-458b-844c-490daa31a5f6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales.approve	2026-09-01 08:11:37.901273+02
8e885ae4-8c7b-4617-8991-7ab4b28737fd	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	loading-dispatch.read	2026-09-01 08:11:37.901273+02
6f9ef36f-46ea-4728-ac6c-43509e9ac00e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	loading-dispatch.create	2026-09-01 08:11:37.901273+02
0ecb1932-5ab4-4f9a-bb32-efcf8222b77f	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	loading-dispatch.edit	2026-09-01 08:11:37.901273+02
2f43030f-6763-45a8-a554-70f971e32520	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	loading-dispatch.delete	2026-09-01 08:11:37.901273+02
aa8b751c-1821-4cb2-adba-d72b01a4bf82	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	loading-dispatch.approve	2026-09-01 08:11:37.901273+02
60fd4eea-2e2e-4dfd-8e3c-6c35009d19c4	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-receipt.read	2026-09-01 08:11:37.901273+02
1c153bb6-53fd-478c-8e84-57c2b4ca0718	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-receipt.create	2026-09-01 08:11:37.901273+02
9855cfdf-b2c4-49b2-abb6-988c339049bc	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-receipt.edit	2026-09-01 08:11:37.901273+02
961ab0b6-4825-460d-8bb7-6b9252b670a0	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-receipt.delete	2026-09-01 08:11:37.901273+02
3c5964e7-297d-42cb-90cd-d0935bd29343	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-receipt.approve	2026-09-01 08:11:37.901273+02
7a31e5ff-276d-496e-a438-5e98583c4531	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-payment.read	2026-09-01 08:11:37.901273+02
8c62eb55-4e5a-4dc0-ba29-1b827845cbb5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-payment.create	2026-09-01 08:11:37.901273+02
36d0e0fc-3b0b-4da8-9cf4-aa8c09eac0a0	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-payment.edit	2026-09-01 08:11:37.901273+02
c23f2dfc-7a9f-4e29-b05b-a593722dcfc3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-payment.delete	2026-09-01 08:11:37.901273+02
c0ee6701-683f-4ead-9aea-295ce033670c	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-payment.approve	2026-09-01 08:11:37.901273+02
67dd8966-68cb-4ac7-b80e-d50569734306	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance.read	2026-09-01 08:11:37.901273+02
8d20f550-4f83-46af-89ee-dbabb4ec086d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance.create	2026-09-01 08:11:37.901273+02
fcb60fe1-6e62-4fb3-99a0-17fb9af266cc	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance.edit	2026-09-01 08:11:37.901273+02
7e9cd570-1b87-4c99-a772-d9f16c20b1f7	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance.delete	2026-09-01 08:11:37.901273+02
a1772468-236a-4313-ad47-13c8162be694	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance.approve	2026-09-01 08:11:37.901273+02
f9bfb43b-7bbd-4fed-9762-c3335fca3fac	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-register.read	2026-09-01 08:11:37.901273+02
b4851b73-33de-461d-8dc4-a03d9b7355cc	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-register.create	2026-09-01 08:11:37.901273+02
32313fad-e2e3-4c3d-b052-ae7c03c8ece6	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-register.edit	2026-09-01 08:11:37.901273+02
c953d99e-d3a0-41e5-bbd0-67239c46af8e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-register.delete	2026-09-01 08:11:37.901273+02
2b3d155d-aaff-4c44-8993-da11b2d0305d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	purchase-register.approve	2026-09-01 08:11:37.901273+02
9630c08c-e044-4a05-ad29-10504302bc0d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales-register.read	2026-09-01 08:11:37.901273+02
34a674b4-ae2e-4022-9f09-74341318fbd4	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales-register.create	2026-09-01 08:11:37.901273+02
b66d478c-4786-4225-9b35-5c91659065ed	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales-register.edit	2026-09-01 08:11:37.901273+02
96bcab65-3f27-42dd-a1e3-7fa3c5dbe21a	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales-register.delete	2026-09-01 08:11:37.901273+02
6f1cbae0-4eca-4e52-8c64-993e754d6448	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	sales-register.approve	2026-09-01 08:11:37.901273+02
96a9c597-0413-4e5c-b5c9-b3d3d77deca1	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-statement.read	2026-09-01 08:11:37.901273+02
994019d7-0dda-44ba-b1f3-a7ad4fe9830e	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-statement.create	2026-09-01 08:11:37.901273+02
dc9afc35-c0d8-4e36-8ae3-77d4bbdc1691	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-statement.edit	2026-09-01 08:11:37.901273+02
024a5349-fee0-4547-8ab3-0cbc65ecdc57	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-statement.delete	2026-09-01 08:11:37.901273+02
914d9bba-d2d9-4b7c-8afe-ccc4061cd808	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	supplier-statement.approve	2026-09-01 08:11:37.901273+02
10e3aa08-57d8-48cb-a7c2-bdc16292b1d3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-statement.read	2026-09-01 08:11:37.901273+02
9cd37b3e-cd56-4695-9016-3f941f321e76	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-statement.create	2026-09-01 08:11:37.901273+02
a0b825c3-f96f-416c-94fb-1a16d029c7e5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-statement.edit	2026-09-01 08:11:37.901273+02
cbd09d2f-ee67-4c11-a48e-6906961ee1b3	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-statement.delete	2026-09-01 08:11:37.901273+02
795416cf-2c84-4c8e-9cf4-28181601fe90	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	customer-statement.approve	2026-09-01 08:11:37.901273+02
a03a2841-b0d6-4fff-9e77-7037b2a84278	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance-report.read	2026-09-01 08:11:37.901273+02
4f2046b0-e0ff-4f9a-b1af-5db976bb1cdf	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance-report.create	2026-09-01 08:11:37.901273+02
353a6555-14da-489b-bbef-85e97c5e73f7	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance-report.edit	2026-09-01 08:11:37.901273+02
ea1e61e5-5d8d-4ca8-820f-de49f3f737d9	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance-report.delete	2026-09-01 08:11:37.901273+02
63353411-f43c-432a-9956-43bd71374ea4	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	labour-attendance-report.approve	2026-09-01 08:11:37.901273+02
1e0ca5f1-dadf-4e41-8a52-f90c8180486b	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	pending-dispatch.read	2026-09-01 08:11:37.901273+02
1396ca6d-ea22-4b09-a5e1-d9d6c62687f5	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	pending-dispatch.create	2026-09-01 08:11:37.901273+02
a3f00928-233e-4bd5-b129-7c3ae6edbbda	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	pending-dispatch.edit	2026-09-01 08:11:37.901273+02
298a8254-557e-4f6b-adb4-30d3fa3dbba1	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	pending-dispatch.delete	2026-09-01 08:11:37.901273+02
62da9236-4ca7-49f9-887c-9082fec8cfd0	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	pending-dispatch.approve	2026-09-01 08:11:37.901273+02
86b5dc9a-a6dd-4e58-8ec8-83477923a739	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	outstanding.read	2026-09-01 08:11:37.901273+02
150f7b90-d773-44b6-92af-150a4ee9eb8c	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	outstanding.create	2026-09-01 08:11:37.901273+02
83d291a1-e245-4377-8258-edf291be0d2d	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	outstanding.edit	2026-09-01 08:11:37.901273+02
92444707-4779-4a88-b58c-f306630469d7	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	outstanding.delete	2026-09-01 08:11:37.901273+02
fb170ae0-b3d3-4e12-a285-6cc9ebc4164c	e76f94cb-165e-41c4-b5c8-68ad71f0ef16	outstanding.approve	2026-09-01 08:11:37.901273+02
e0f32740-8fdf-4bb0-9acd-6d66cff02c49	9bad869b-014b-455c-8df5-e562a17bd782	dashboard.read	2026-09-02 07:13:41.279481+02
9079522d-fdc7-4038-ba9e-381b17002669	9bad869b-014b-455c-8df5-e562a17bd782	dashboard.create	2026-09-02 07:13:41.279481+02
eda73a18-115b-4f0c-b7c8-3098e950ce45	9bad869b-014b-455c-8df5-e562a17bd782	dashboard.edit	2026-09-02 07:13:41.279481+02
91bac6c2-bb39-4641-a676-a75b0ffd92de	9bad869b-014b-455c-8df5-e562a17bd782	dashboard.delete	2026-09-02 07:13:41.279481+02
038f59b7-675f-4d74-b405-f4d5601440e7	9bad869b-014b-455c-8df5-e562a17bd782	dashboard.approve	2026-09-02 07:13:41.279481+02
2703a68c-5741-4d1a-ad06-3319dad8e87e	9bad869b-014b-455c-8df5-e562a17bd782	organization.read	2026-09-02 07:13:41.279481+02
bc96aa67-f254-40bf-a55e-40802982cdf6	9bad869b-014b-455c-8df5-e562a17bd782	organization.create	2026-09-02 07:13:41.279481+02
bf6c9790-0616-4f91-8fe9-f76c417090bd	9bad869b-014b-455c-8df5-e562a17bd782	organization.edit	2026-09-02 07:13:41.279481+02
351ac454-b277-40f1-a730-88788a121eb4	9bad869b-014b-455c-8df5-e562a17bd782	organization.delete	2026-09-02 07:13:41.279481+02
3c62a80c-af8c-4764-bfc1-817c7259e86c	9bad869b-014b-455c-8df5-e562a17bd782	organization.approve	2026-09-02 07:13:41.279481+02
688f44ab-9755-4c14-b029-5d7ebc3b9dc7	9bad869b-014b-455c-8df5-e562a17bd782	item.read	2026-09-02 07:13:41.279481+02
ef2a8119-33e1-4eb6-b2cc-8254ff42c8a8	9bad869b-014b-455c-8df5-e562a17bd782	item.create	2026-09-02 07:13:41.279481+02
fe979400-ec30-4a36-953e-6e27863a614d	9bad869b-014b-455c-8df5-e562a17bd782	item.edit	2026-09-02 07:13:41.279481+02
42755412-ce95-43ef-b3c6-2fa934291f44	9bad869b-014b-455c-8df5-e562a17bd782	item.delete	2026-09-02 07:13:41.279481+02
431decc5-b23c-4828-b376-29ad54083894	9bad869b-014b-455c-8df5-e562a17bd782	item.approve	2026-09-02 07:13:41.279481+02
1f9a370b-efc0-4d12-b93f-eac7e10ef880	9bad869b-014b-455c-8df5-e562a17bd782	gunnybag.read	2026-09-02 07:13:41.279481+02
f3745fdd-f65d-4e1a-8167-2b056cc050a9	9bad869b-014b-455c-8df5-e562a17bd782	gunnybag.create	2026-09-02 07:13:41.279481+02
2c606fc2-f456-442e-8f50-0f5200a18300	9bad869b-014b-455c-8df5-e562a17bd782	gunnybag.edit	2026-09-02 07:13:41.279481+02
25f119f2-ffae-4ee9-87a1-3e03cacd6ad8	9bad869b-014b-455c-8df5-e562a17bd782	gunnybag.delete	2026-09-02 07:13:41.279481+02
fe7c0d63-a582-410d-8ae8-398adc29a078	9bad869b-014b-455c-8df5-e562a17bd782	gunnybag.approve	2026-09-02 07:13:41.279481+02
0c293977-17fb-4a09-b772-c1871634c1e5	9bad869b-014b-455c-8df5-e562a17bd782	supplier.read	2026-09-02 07:13:41.279481+02
d302246f-65ad-49f7-acd9-594ae524d4db	9bad869b-014b-455c-8df5-e562a17bd782	supplier.create	2026-09-02 07:13:41.279481+02
b7d86675-369a-4b54-aee3-ba9701420d86	9bad869b-014b-455c-8df5-e562a17bd782	supplier.edit	2026-09-02 07:13:41.279481+02
aaff343c-5e4a-4780-9928-63c86c1e8abb	9bad869b-014b-455c-8df5-e562a17bd782	supplier.delete	2026-09-02 07:13:41.279481+02
44c532c2-7f71-4846-8526-f378e61e2f4e	9bad869b-014b-455c-8df5-e562a17bd782	supplier.approve	2026-09-02 07:13:41.279481+02
c6b22404-7e46-48a5-9a47-62dc7ad2e040	9bad869b-014b-455c-8df5-e562a17bd782	customer.read	2026-09-02 07:13:41.279481+02
b9dd6442-02d3-44fe-8adf-27796a34cde9	9bad869b-014b-455c-8df5-e562a17bd782	customer.create	2026-09-02 07:13:41.279481+02
c15b28e8-4ca3-4d5b-88d0-71476154921b	9bad869b-014b-455c-8df5-e562a17bd782	customer.edit	2026-09-02 07:13:41.279481+02
b97427a6-fde0-4b6b-ad12-261e868e9e21	9bad869b-014b-455c-8df5-e562a17bd782	customer.delete	2026-09-02 07:13:41.279481+02
9d407426-bc20-416e-94bc-6cb1ff66c883	9bad869b-014b-455c-8df5-e562a17bd782	customer.approve	2026-09-02 07:13:41.279481+02
beba0c53-4c87-4366-8cdb-a5056ec711ee	9bad869b-014b-455c-8df5-e562a17bd782	labour.read	2026-09-02 07:13:41.279481+02
976994a3-5719-4563-b0f0-7acb50867263	9bad869b-014b-455c-8df5-e562a17bd782	labour.create	2026-09-02 07:13:41.279481+02
112b0ecc-0ace-4615-a6cd-66c0ba83974f	9bad869b-014b-455c-8df5-e562a17bd782	labour.edit	2026-09-02 07:13:41.279481+02
3b83400a-50d5-4ab1-b956-0a01a4a0290b	9bad869b-014b-455c-8df5-e562a17bd782	labour.delete	2026-09-02 07:13:41.279481+02
b089e1f7-adb1-4bda-9101-9617a98b2716	9bad869b-014b-455c-8df5-e562a17bd782	labour.approve	2026-09-02 07:13:41.279481+02
e5162d70-79cb-426c-804b-4f83369ce65f	9bad869b-014b-455c-8df5-e562a17bd782	bagpurchase.read	2026-09-02 07:13:41.279481+02
9c21eb11-ed1a-4bac-afae-8425ea440d1f	9bad869b-014b-455c-8df5-e562a17bd782	bagpurchase.create	2026-09-02 07:13:41.279481+02
d501d024-0c0e-4135-b248-4d253ff10403	9bad869b-014b-455c-8df5-e562a17bd782	bagpurchase.edit	2026-09-02 07:13:41.279481+02
9495a2b2-4da2-45d3-bcd8-0c5089417dd4	9bad869b-014b-455c-8df5-e562a17bd782	bagpurchase.delete	2026-09-02 07:13:41.279481+02
44883bf5-b41e-4181-9f69-d1199d4e4a79	9bad869b-014b-455c-8df5-e562a17bd782	bagpurchase.approve	2026-09-02 07:13:41.279481+02
da74b7ec-3a19-4a91-82b3-2d88f3452b6a	9bad869b-014b-455c-8df5-e562a17bd782	roles.read	2026-09-02 07:13:41.279481+02
e19bcae9-9012-4e57-b03b-c0264ad12e4d	9bad869b-014b-455c-8df5-e562a17bd782	roles.create	2026-09-02 07:13:41.279481+02
30d04327-c294-426f-a76e-f8a89f2f4c22	9bad869b-014b-455c-8df5-e562a17bd782	roles.edit	2026-09-02 07:13:41.279481+02
5ea1e948-954e-44a9-864f-2c9809df7c8d	9bad869b-014b-455c-8df5-e562a17bd782	roles.delete	2026-09-02 07:13:41.279481+02
394274e7-6ed0-4585-bb82-30621de508be	9bad869b-014b-455c-8df5-e562a17bd782	roles.approve	2026-09-02 07:13:41.279481+02
9ae7cff3-9898-4bda-991d-47e3c722c039	9bad869b-014b-455c-8df5-e562a17bd782	users.read	2026-09-02 07:13:41.279481+02
eb1aa337-5573-407b-ad5f-8ad8dfcf5d13	9bad869b-014b-455c-8df5-e562a17bd782	users.create	2026-09-02 07:13:41.279481+02
faf118e8-2d4a-40f3-aa13-4872146776ec	9bad869b-014b-455c-8df5-e562a17bd782	users.edit	2026-09-02 07:13:41.279481+02
407210c9-efeb-4519-a1e9-46d03c556b80	9bad869b-014b-455c-8df5-e562a17bd782	users.delete	2026-09-02 07:13:41.279481+02
154c3f9a-aa06-4d42-9381-0d8292b51039	9bad869b-014b-455c-8df5-e562a17bd782	users.approve	2026-09-02 07:13:41.279481+02
0953a949-83f7-4d38-85af-ad23ef798ca5	9bad869b-014b-455c-8df5-e562a17bd782	user-permission.read	2026-09-02 07:13:41.279481+02
593af80a-7b7c-4359-93d1-6dcad00f16fc	9bad869b-014b-455c-8df5-e562a17bd782	user-permission.create	2026-09-02 07:13:41.279481+02
69d47bf6-6dd8-43ef-a5f7-06651ee5d6ab	9bad869b-014b-455c-8df5-e562a17bd782	user-permission.edit	2026-09-02 07:13:41.279481+02
bc029ad8-6945-45f0-9ee3-bdcd001385e9	9bad869b-014b-455c-8df5-e562a17bd782	user-permission.delete	2026-09-02 07:13:41.279481+02
931c4ea1-9c12-4aea-9a12-c2efeeab13f2	9bad869b-014b-455c-8df5-e562a17bd782	user-permission.approve	2026-09-02 07:13:41.279481+02
937525d2-3445-40dd-a773-0f2f22bb1076	9bad869b-014b-455c-8df5-e562a17bd782	branches.read	2026-09-02 07:13:41.279481+02
d5ad9d30-53f1-45f9-acf0-e72e07c87e06	9bad869b-014b-455c-8df5-e562a17bd782	branches.create	2026-09-02 07:13:41.279481+02
e565a94a-a865-4053-ae70-88c6191f7361	9bad869b-014b-455c-8df5-e562a17bd782	branches.edit	2026-09-02 07:13:41.279481+02
ad688f10-296d-4844-839a-12f16bfd6357	9bad869b-014b-455c-8df5-e562a17bd782	branches.delete	2026-09-02 07:13:41.279481+02
a01115aa-422b-4f3a-aabc-b74d24ac96c8	9bad869b-014b-455c-8df5-e562a17bd782	branches.approve	2026-09-02 07:13:41.279481+02
67807ab1-047c-4033-a185-1fb5dce96070	9bad869b-014b-455c-8df5-e562a17bd782	branch-master.read	2026-09-02 07:13:41.279481+02
1a0852d4-2e63-4d0b-aa36-7be20f88927a	9bad869b-014b-455c-8df5-e562a17bd782	branch-master.create	2026-09-02 07:13:41.279481+02
edf347e7-2d4f-4266-99ce-1a753a1b3c16	9bad869b-014b-455c-8df5-e562a17bd782	branch-master.edit	2026-09-02 07:13:41.279481+02
c3caf08b-1b24-4738-9e6a-4ab004acf553	9bad869b-014b-455c-8df5-e562a17bd782	branch-master.delete	2026-09-02 07:13:41.279481+02
027ea6c5-9526-4e9f-83b0-79ce1863791b	9bad869b-014b-455c-8df5-e562a17bd782	branch-master.approve	2026-09-02 07:13:41.279481+02
cdbc1319-8062-4357-83b5-a75010c5b786	9bad869b-014b-455c-8df5-e562a17bd782	purchase-order.read	2026-09-02 07:13:41.279481+02
0c8eaa14-6404-410a-b8a8-8ba4fca5fa4e	9bad869b-014b-455c-8df5-e562a17bd782	purchase-order.create	2026-09-02 07:13:41.279481+02
fc0c2c92-ceec-434e-a72e-e7b94da0b770	9bad869b-014b-455c-8df5-e562a17bd782	purchase-order.edit	2026-09-02 07:13:41.279481+02
d88db6fb-7178-491f-b854-3d6f900948a9	9bad869b-014b-455c-8df5-e562a17bd782	purchase-order.delete	2026-09-02 07:13:41.279481+02
4f9731f1-e834-4715-b70a-ba92d0e0ea31	9bad869b-014b-455c-8df5-e562a17bd782	purchase-order.approve	2026-09-02 07:13:41.279481+02
b544d3d4-5586-46b2-be60-681d79671a5e	9bad869b-014b-455c-8df5-e562a17bd782	purchase-invoice.read	2026-09-02 07:13:41.279481+02
bcee5c4a-8a23-4b08-90d8-b9409ff3874f	9bad869b-014b-455c-8df5-e562a17bd782	purchase-invoice.create	2026-09-02 07:13:41.279481+02
6799aacd-3f37-4066-88fc-e4ad1c7df652	9bad869b-014b-455c-8df5-e562a17bd782	purchase-invoice.edit	2026-09-02 07:13:41.279481+02
d33d0db5-4667-4a6d-aa0d-788a3b59ec03	9bad869b-014b-455c-8df5-e562a17bd782	purchase-invoice.delete	2026-09-02 07:13:41.279481+02
378f678d-b445-4779-92be-31465ea06c8e	9bad869b-014b-455c-8df5-e562a17bd782	purchase-invoice.approve	2026-09-02 07:13:41.279481+02
a6e47beb-5ce6-4d31-b469-0cedc7756fd8	9bad869b-014b-455c-8df5-e562a17bd782	sales.read	2026-09-02 07:13:41.279481+02
aacd169b-3352-4c3f-8ca8-5a29afbbf84d	9bad869b-014b-455c-8df5-e562a17bd782	sales.create	2026-09-02 07:13:41.279481+02
0abf6d9a-0a53-4f3c-a5a0-16693d3adbd9	9bad869b-014b-455c-8df5-e562a17bd782	sales.edit	2026-09-02 07:13:41.279481+02
6dc10fbd-c07f-45f7-9443-87613bd9e5c2	9bad869b-014b-455c-8df5-e562a17bd782	sales.delete	2026-09-02 07:13:41.279481+02
4ea6f934-15d9-4d3c-9903-81f2387f5c48	9bad869b-014b-455c-8df5-e562a17bd782	sales.approve	2026-09-02 07:13:41.279481+02
2fe54cf4-671b-4f3c-9108-e85368d7b8bf	9bad869b-014b-455c-8df5-e562a17bd782	loading-dispatch.read	2026-09-02 07:13:41.279481+02
53cb57db-9033-4d78-bde3-7747a8f5141a	9bad869b-014b-455c-8df5-e562a17bd782	loading-dispatch.create	2026-09-02 07:13:41.279481+02
568e51b0-ca7d-4503-8612-a7e54968305e	9bad869b-014b-455c-8df5-e562a17bd782	loading-dispatch.edit	2026-09-02 07:13:41.279481+02
0575a18e-ee53-409a-aaf0-89b25e69c445	9bad869b-014b-455c-8df5-e562a17bd782	loading-dispatch.delete	2026-09-02 07:13:41.279481+02
4c0cb43f-8cc2-46fd-ba02-e4d1e1d3df94	9bad869b-014b-455c-8df5-e562a17bd782	loading-dispatch.approve	2026-09-02 07:13:41.279481+02
ee141125-2a5e-485a-a13e-e945cecd5cbc	9bad869b-014b-455c-8df5-e562a17bd782	customer-receipt.read	2026-09-02 07:13:41.279481+02
af911043-ded3-4d16-831c-6b39ffd45882	9bad869b-014b-455c-8df5-e562a17bd782	customer-receipt.create	2026-09-02 07:13:41.279481+02
46adf141-24ae-4ee5-bd34-de7ddb12d895	9bad869b-014b-455c-8df5-e562a17bd782	customer-receipt.edit	2026-09-02 07:13:41.279481+02
119cdcee-2f02-46f7-9b7d-85897877e423	9bad869b-014b-455c-8df5-e562a17bd782	customer-receipt.delete	2026-09-02 07:13:41.279481+02
f0790a7d-d42e-498d-adcb-2cb6f85d8599	9bad869b-014b-455c-8df5-e562a17bd782	customer-receipt.approve	2026-09-02 07:13:41.279481+02
82f66131-dd8f-4507-b4f4-4ea724a29430	9bad869b-014b-455c-8df5-e562a17bd782	supplier-payment.read	2026-09-02 07:13:41.279481+02
8962d574-929d-459f-a443-9b4fc4990681	9bad869b-014b-455c-8df5-e562a17bd782	supplier-payment.create	2026-09-02 07:13:41.279481+02
f5e2a96d-6973-4784-88c1-48867e249731	9bad869b-014b-455c-8df5-e562a17bd782	supplier-payment.edit	2026-09-02 07:13:41.279481+02
c3c8ceb3-24a0-48df-aaca-eb45871598f2	9bad869b-014b-455c-8df5-e562a17bd782	supplier-payment.delete	2026-09-02 07:13:41.279481+02
2f5c82e2-c654-45fc-a7bf-839e87fb80e7	9bad869b-014b-455c-8df5-e562a17bd782	supplier-payment.approve	2026-09-02 07:13:41.279481+02
de5896f0-3109-4b63-b5fa-c734e7791a47	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance.read	2026-09-02 07:13:41.279481+02
97bb08c8-9713-455d-b0f5-13c0f3ecddc0	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance.create	2026-09-02 07:13:41.279481+02
c1e3c10c-343a-4ed1-8d4b-f91c99d62bf9	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance.edit	2026-09-02 07:13:41.279481+02
82711575-f2e6-44b7-8e5b-7aef41767e05	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance.delete	2026-09-02 07:13:41.279481+02
98e5e6c4-b7da-46a2-8b8a-fbf985196f90	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance.approve	2026-09-02 07:13:41.279481+02
39a98205-c813-42a7-b99c-8a06b62b1966	9bad869b-014b-455c-8df5-e562a17bd782	purchase-register.read	2026-09-02 07:13:41.279481+02
c69fb4d4-58f7-4e83-9692-251716301d11	9bad869b-014b-455c-8df5-e562a17bd782	purchase-register.create	2026-09-02 07:13:41.279481+02
a26fd42e-c884-4302-9b25-5de1fb17b9e2	9bad869b-014b-455c-8df5-e562a17bd782	purchase-register.edit	2026-09-02 07:13:41.279481+02
2527407b-3900-48c8-b846-8aeefc417cde	9bad869b-014b-455c-8df5-e562a17bd782	purchase-register.delete	2026-09-02 07:13:41.279481+02
60fa0689-b827-4a75-9a46-95590f09cb45	9bad869b-014b-455c-8df5-e562a17bd782	purchase-register.approve	2026-09-02 07:13:41.279481+02
593f3e82-0afb-4206-ad8a-6593ca9f88e4	9bad869b-014b-455c-8df5-e562a17bd782	sales-register.read	2026-09-02 07:13:41.279481+02
cf0f55f9-feb5-4bcf-a47d-61ffb7733fd1	9bad869b-014b-455c-8df5-e562a17bd782	sales-register.create	2026-09-02 07:13:41.279481+02
b4f7fe7d-daad-422b-b696-f1615248b9d8	9bad869b-014b-455c-8df5-e562a17bd782	sales-register.edit	2026-09-02 07:13:41.279481+02
5beda6a4-c6cc-4caf-ab94-c8e119d83a41	9bad869b-014b-455c-8df5-e562a17bd782	sales-register.delete	2026-09-02 07:13:41.279481+02
fad404f6-153b-4c2b-91c7-f510799f5e75	9bad869b-014b-455c-8df5-e562a17bd782	sales-register.approve	2026-09-02 07:13:41.279481+02
5c769961-2505-4958-81b8-34464ed8e502	9bad869b-014b-455c-8df5-e562a17bd782	supplier-statement.read	2026-09-02 07:13:41.279481+02
bf34c41b-4db6-42db-a7d6-666afd3f736e	9bad869b-014b-455c-8df5-e562a17bd782	supplier-statement.create	2026-09-02 07:13:41.279481+02
df95e3e7-4ff7-471a-bff9-6ac276817515	9bad869b-014b-455c-8df5-e562a17bd782	supplier-statement.edit	2026-09-02 07:13:41.279481+02
b791a6fc-2e3d-4887-9dc3-c42c0face428	9bad869b-014b-455c-8df5-e562a17bd782	supplier-statement.delete	2026-09-02 07:13:41.279481+02
2843d98d-96bf-49e0-8a74-51a2b1bc36f4	9bad869b-014b-455c-8df5-e562a17bd782	supplier-statement.approve	2026-09-02 07:13:41.279481+02
c3a5b4fb-1bec-4ddc-b291-ce7cf9c0901d	9bad869b-014b-455c-8df5-e562a17bd782	customer-statement.read	2026-09-02 07:13:41.279481+02
a5ae1531-e1d0-41e8-af4c-1dfa4bc84bef	9bad869b-014b-455c-8df5-e562a17bd782	customer-statement.create	2026-09-02 07:13:41.279481+02
824e456e-79b8-484a-8b16-06f651def3f3	9bad869b-014b-455c-8df5-e562a17bd782	customer-statement.edit	2026-09-02 07:13:41.279481+02
80b32b72-405c-451a-b065-9857b04f1897	9bad869b-014b-455c-8df5-e562a17bd782	customer-statement.delete	2026-09-02 07:13:41.279481+02
4bd665d6-eee6-48e3-8f6a-a935c0b5aa0b	9bad869b-014b-455c-8df5-e562a17bd782	customer-statement.approve	2026-09-02 07:13:41.279481+02
7db4b2b1-242d-4fb5-888a-61dd460f361c	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance-report.read	2026-09-02 07:13:41.279481+02
4a66f0b6-20b2-486a-839f-4aaf98b761df	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance-report.create	2026-09-02 07:13:41.279481+02
18c1deca-93e1-477f-bfbf-770cf88a5983	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance-report.edit	2026-09-02 07:13:41.279481+02
a5c15df3-fdd1-4944-af7f-3fbbd67eab50	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance-report.delete	2026-09-02 07:13:41.279481+02
6648547e-16e1-4ab8-8256-684ce6d58dce	9bad869b-014b-455c-8df5-e562a17bd782	labour-attendance-report.approve	2026-09-02 07:13:41.279481+02
8eb438fc-17c1-44bf-9a60-3a1be2fa9cac	9bad869b-014b-455c-8df5-e562a17bd782	pending-dispatch.read	2026-09-02 07:13:41.279481+02
0a0cd0b2-fe3b-43c9-88fe-bf259837286a	9bad869b-014b-455c-8df5-e562a17bd782	pending-dispatch.create	2026-09-02 07:13:41.279481+02
01c5c829-a0ef-4d26-bdcf-1447886491a6	9bad869b-014b-455c-8df5-e562a17bd782	pending-dispatch.edit	2026-09-02 07:13:41.279481+02
e7e1566b-4abf-4f44-8a36-eaf103f4b1ca	9bad869b-014b-455c-8df5-e562a17bd782	pending-dispatch.delete	2026-09-02 07:13:41.279481+02
2516fc8c-4771-4f05-bd41-afe952c53eaa	9bad869b-014b-455c-8df5-e562a17bd782	pending-dispatch.approve	2026-09-02 07:13:41.279481+02
a07e3537-6138-4ee9-8930-b0122539fb58	9bad869b-014b-455c-8df5-e562a17bd782	outstanding.read	2026-09-02 07:13:41.279481+02
c2bae287-83cb-4c95-a864-0a21ef5162b2	9bad869b-014b-455c-8df5-e562a17bd782	outstanding.create	2026-09-02 07:13:41.279481+02
ae3598d0-3e56-4f03-a5bf-e53f9c28c1c5	9bad869b-014b-455c-8df5-e562a17bd782	outstanding.edit	2026-09-02 07:13:41.279481+02
b87f6366-25c8-4225-8f8f-ef594602d178	9bad869b-014b-455c-8df5-e562a17bd782	outstanding.delete	2026-09-02 07:13:41.279481+02
6c40d1be-4dc0-42b3-83cd-cd7ac2ba78f7	9bad869b-014b-455c-8df5-e562a17bd782	outstanding.approve	2026-09-02 07:13:41.279481+02
fea84bf8-dafa-4470-b980-073edff316cd	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.read	2026-09-29 09:25:47.399403+02
656828a9-6248-4fde-921f-8d9b91cdfa1e	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.create	2026-09-29 09:25:47.399403+02
fbccb343-2161-447b-8a70-15a0a9fb5efa	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.edit	2026-09-29 09:25:47.399403+02
348fa4fa-2af1-42c5-95f8-97e6ba8b06b0	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.delete	2026-09-29 09:25:47.399403+02
c20f4e7b-fafa-4a10-ac41-266713de33e6	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.approve	2026-09-29 09:25:47.399403+02
367c69fd-2a4d-4abd-a4b8-46ecf079291d	0db77416-723d-4eb8-915c-1367c0cbe0d4	dashboard.print	2026-09-29 09:25:47.399403+02
32c3f0b3-4fc0-4857-bcaf-6153de73538f	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.read	2026-09-29 09:25:47.399403+02
2e0c2fab-ad74-489e-81fa-6b6ca8055c32	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.create	2026-09-29 09:25:47.399403+02
8669ada1-64c5-422d-bcf9-ae0325df80c9	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.edit	2026-09-29 09:25:47.399403+02
bf6308e4-dae3-44f7-9c2d-48b321aaece3	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.delete	2026-09-29 09:25:47.399403+02
090f62d1-6bc2-412b-8030-cd90338bac39	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.approve	2026-09-29 09:25:47.399403+02
e9ea6e08-7086-4d0e-9bba-b95d289c2e37	0db77416-723d-4eb8-915c-1367c0cbe0d4	organization.print	2026-09-29 09:25:47.399403+02
c60465e1-e82e-4eff-9f45-28bdc57fd3d7	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.read	2026-09-29 09:25:47.399403+02
68d4e1f1-eee3-4254-9bc2-042e4c0e57b1	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.create	2026-09-29 09:25:47.399403+02
4a5a8f3c-3cee-4eab-a5d3-89282ac7338b	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.edit	2026-09-29 09:25:47.399403+02
eae4ae76-bd26-49e0-b976-be582191fb62	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.delete	2026-09-29 09:25:47.399403+02
98628039-1cce-465b-bf0a-2ff156f6e8f9	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.approve	2026-09-29 09:25:47.399403+02
36a316c2-297b-4ec2-a06a-7eb5ce104dc7	0db77416-723d-4eb8-915c-1367c0cbe0d4	item.print	2026-09-29 09:25:47.399403+02
535591fa-cce4-430d-8b2f-4acce9e0d503	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.read	2026-09-29 09:25:47.399403+02
e3f00e50-b4b4-4726-b657-f9cefebabe8d	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.create	2026-09-29 09:25:47.399403+02
3f56b384-e3f2-40d4-86a1-9052ec230c16	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.edit	2026-09-29 09:25:47.399403+02
69a99168-497d-46b8-af3a-b718b9e866c4	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.delete	2026-09-29 09:25:47.399403+02
481b0f79-deea-4790-8b3f-dc9b5ef3bcf9	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.approve	2026-09-29 09:25:47.399403+02
94476ca0-5cdf-4674-bac7-d0ab239e8345	0db77416-723d-4eb8-915c-1367c0cbe0d4	gunnybag.print	2026-09-29 09:25:47.399403+02
53228937-028f-4fa0-9e11-386fa9437e4d	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.read	2026-09-29 09:25:47.399403+02
7d8b7add-224a-4d48-92a0-2a320dcb21bc	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.create	2026-09-29 09:25:47.399403+02
3c919718-e31e-4d35-9195-ebda3dee217e	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.edit	2026-09-29 09:25:47.399403+02
d3382249-ffdb-4567-ac91-7d628c950ed3	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.delete	2026-09-29 09:25:47.399403+02
343eb6ff-3b7b-4ad0-bcd0-86ad2a33a9bf	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.approve	2026-09-29 09:25:47.399403+02
e685ea8d-d76d-41c0-b7ee-fecb29a218a2	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier.print	2026-09-29 09:25:47.399403+02
3ba4f12d-20a4-4a2e-87dc-19830a793a00	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.read	2026-09-29 09:25:47.399403+02
563dcea4-e3af-4832-acc7-cfe44d11a63c	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.create	2026-09-29 09:25:47.399403+02
c95f522f-2823-423e-b08e-6adbff42c2a7	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.edit	2026-09-29 09:25:47.399403+02
ea9d76a9-e670-4349-bea7-86ab6a61c764	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.delete	2026-09-29 09:25:47.399403+02
dbf359cd-d63f-4b35-9aa5-6e63d3dd4849	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.approve	2026-09-29 09:25:47.399403+02
6ab42dd2-a55c-4c91-8703-a983ebbbdde0	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer.print	2026-09-29 09:25:47.399403+02
ec701541-90ca-48a7-9c65-aa26f388d3f5	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.read	2026-09-29 09:25:47.399403+02
d7413f7a-31cc-4883-a580-449cefcbe2c1	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.create	2026-09-29 09:25:47.399403+02
2ae76dac-dd15-41ae-b646-5ef87bb1aa90	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.edit	2026-09-29 09:25:47.399403+02
b7097bd2-4764-4572-aaec-e941e83d5846	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.delete	2026-09-29 09:25:47.399403+02
b899c4d4-34cf-44ee-8bf1-77d5d8caa26c	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.approve	2026-09-29 09:25:47.399403+02
0121b8dd-99df-4bfb-8525-612b592751f4	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour.print	2026-09-29 09:25:47.399403+02
526992af-9fdd-4f24-bd0a-04dab2419e2a	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.read	2026-09-29 09:25:47.399403+02
de5f3e37-e22c-4eaf-8157-f5b238574801	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.create	2026-09-29 09:25:47.399403+02
fa627a9f-e616-4c20-a9bf-dea34356de58	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.edit	2026-09-29 09:25:47.399403+02
ce5ca946-f054-4b51-a398-e0fa3afe38de	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.delete	2026-09-29 09:25:47.399403+02
690b3b59-5ff3-4215-8814-f502e5b0efb1	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.approve	2026-09-29 09:25:47.399403+02
9d85ad71-89ea-4792-8885-9386cb8d0721	0db77416-723d-4eb8-915c-1367c0cbe0d4	bagpurchase.print	2026-09-29 09:25:47.399403+02
e823237d-ee67-4509-9ed9-54c7b7faafa8	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.read	2026-09-29 09:25:47.399403+02
7fef87ae-09da-4659-a6bc-5b85f6e02417	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.create	2026-09-29 09:25:47.399403+02
b4c80181-c881-4cd7-af2d-b9c56bdbb4af	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.edit	2026-09-29 09:25:47.399403+02
7c00e3a0-acd8-4762-bb46-8ed1d517aa43	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.delete	2026-09-29 09:25:47.399403+02
b5bb1bb1-d817-4eea-a8eb-55dafd2bbec6	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.approve	2026-09-29 09:25:47.399403+02
40e8e6fc-dc75-49cd-b452-55af26989f94	0db77416-723d-4eb8-915c-1367c0cbe0d4	roles.print	2026-09-29 09:25:47.399403+02
ce6fa695-ba23-42c8-bfad-4475486c64ec	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.read	2026-09-29 09:25:47.399403+02
4f6d8c1a-c430-4f9c-90f2-5f80c2de23c8	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.create	2026-09-29 09:25:47.399403+02
be3b277d-03b2-4dbc-9a36-fee99d43da40	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.edit	2026-09-29 09:25:47.399403+02
178e0564-0a4f-4cf3-8f65-4a7a78bcc5a1	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.delete	2026-09-29 09:25:47.399403+02
0440297b-a635-4484-b1c8-97d6bb6c9754	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.approve	2026-09-29 09:25:47.399403+02
fdbb52c9-c29b-49e4-b069-f41ca93caa2c	0db77416-723d-4eb8-915c-1367c0cbe0d4	users.print	2026-09-29 09:25:47.399403+02
923ae10b-c6fd-42db-9a4b-285d23a9050c	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.read	2026-09-29 09:25:47.399403+02
c3364129-66af-4adf-bb62-582cb52258c1	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.create	2026-09-29 09:25:47.399403+02
8e8c6464-7cff-42b8-8044-130715653ba5	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.edit	2026-09-29 09:25:47.399403+02
86ca8040-f201-4310-8c9f-310900263d48	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.delete	2026-09-29 09:25:47.399403+02
8b1c41f8-6982-4fea-8b54-1f8b3f4c853a	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.approve	2026-09-29 09:25:47.399403+02
ee79b3c5-5a2d-4922-b242-e598852b5bfd	0db77416-723d-4eb8-915c-1367c0cbe0d4	user-permission.print	2026-09-29 09:25:47.399403+02
19c6df85-e536-4ebe-8e18-c1dc3a87b184	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.read	2026-09-29 09:25:47.399403+02
bd315900-7077-4dad-b45f-9f47f2e8470f	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.create	2026-09-29 09:25:47.399403+02
9d5b73c4-bd19-4e84-9be9-59e632bd2f84	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.edit	2026-09-29 09:25:47.399403+02
1985cb65-a1d4-4545-8e93-7ec2f7941c0c	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.delete	2026-09-29 09:25:47.399403+02
4f930a21-e87c-4936-ab30-85225c89e325	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.approve	2026-09-29 09:25:47.399403+02
09eb8194-fd4d-4a7d-a665-0dd3a24a6314	0db77416-723d-4eb8-915c-1367c0cbe0d4	branches.print	2026-09-29 09:25:47.399403+02
446f1d6f-64b9-4be1-9843-929c44c5cddf	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.read	2026-09-29 09:25:47.399403+02
5dbdd05f-f802-4583-934d-ac11844b6216	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.create	2026-09-29 09:25:47.399403+02
5fc91cb2-e289-4e67-837f-13247b83ec16	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.edit	2026-09-29 09:25:47.399403+02
f45b6770-0db3-4a6b-9dec-dc7f64bb2270	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.delete	2026-09-29 09:25:47.399403+02
0044e9f6-7737-466b-90fe-1ca5f4441b0a	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.approve	2026-09-29 09:25:47.399403+02
0440f4a4-29b2-4282-a820-4be9dab01562	0db77416-723d-4eb8-915c-1367c0cbe0d4	branch-master.print	2026-09-29 09:25:47.399403+02
01d8afe4-7315-4ad2-b904-8508158791ae	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.read	2026-09-29 09:25:47.399403+02
b1294225-41bc-4e82-9366-d300cafaff87	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.create	2026-09-29 09:25:47.399403+02
06720537-68e5-4f24-b7c9-3218c9844fde	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.edit	2026-09-29 09:25:47.399403+02
eea8e268-f294-4dcc-a7ca-0f2cf5862253	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.delete	2026-09-29 09:25:47.399403+02
4b49a59d-0cfc-422f-bfd0-2a80567520d5	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.approve	2026-09-29 09:25:47.399403+02
20da74a6-66d5-4dd2-94f7-dff5e3d74be6	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-order.print	2026-09-29 09:25:47.399403+02
b664fca1-8f89-4a2d-b8a4-68b5a015263a	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.read	2026-09-29 09:25:47.399403+02
b0365276-8e8b-48fe-9525-1fe1a5969e4f	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.create	2026-09-29 09:25:47.399403+02
7d197e9a-4da0-46ec-a3ac-48e3ed39de42	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.edit	2026-09-29 09:25:47.399403+02
7c8a05ab-b660-447c-b344-a59833841901	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.delete	2026-09-29 09:25:47.399403+02
b18936d2-2e98-49cd-ad35-ddcdc999c1df	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.approve	2026-09-29 09:25:47.399403+02
51c24324-a528-4b6e-be2c-ecbcb199aaeb	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-invoice.print	2026-09-29 09:25:47.399403+02
f04d21a0-20fd-4ba5-ac6d-92fd9655cf95	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.read	2026-09-29 09:25:47.399403+02
4cf55226-ab7f-483a-bfc3-d09b7bd0b8ce	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.create	2026-09-29 09:25:47.399403+02
04d505c8-efc2-4c91-8e2f-4bd8f95888fb	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.edit	2026-09-29 09:25:47.399403+02
bc87a817-a1a1-4653-8656-b36dd9ba36ee	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.delete	2026-09-29 09:25:47.399403+02
6c93407a-5964-4703-8001-7c0778ea9c01	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.approve	2026-09-29 09:25:47.399403+02
309e31da-75e0-47b2-9f97-0fefadd41334	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales.print	2026-09-29 09:25:47.399403+02
d43a8489-be3d-4795-9194-b09502665c3a	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.read	2026-09-29 09:25:47.399403+02
e5d784e3-4d22-45df-918d-2cee0d708a28	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.create	2026-09-29 09:25:47.399403+02
d724d9d4-9c98-4cb9-9d40-3ce3e1a3eeba	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.edit	2026-09-29 09:25:47.399403+02
aa918baa-c181-4ab8-b323-9a3329fb9462	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.delete	2026-09-29 09:25:47.399403+02
70cb0bcc-86b4-4721-b449-fba24137c131	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.approve	2026-09-29 09:25:47.399403+02
46818658-0bfd-4d78-9f06-e5cd47cba5f5	0db77416-723d-4eb8-915c-1367c0cbe0d4	loading-dispatch.print	2026-09-29 09:25:47.399403+02
7cae571e-9fea-4674-8eea-1df8c15a11df	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.read	2026-09-29 09:25:47.399403+02
d885c060-42b2-4cd9-8314-376b63a39857	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.create	2026-09-29 09:25:47.399403+02
659c64e1-3353-41d1-aaca-1adabe43853e	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.edit	2026-09-29 09:25:47.399403+02
c52088b1-c198-4947-8ecb-06c68e59e22c	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.delete	2026-09-29 09:25:47.399403+02
bd51b6af-d27e-4627-81f9-6a209ab41d88	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.approve	2026-09-29 09:25:47.399403+02
ca42f432-5101-48fd-897d-4f72dba9ad34	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-receipt.print	2026-09-29 09:25:47.399403+02
b1c2380e-a2f6-43c9-a05a-2320c8e722b1	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.read	2026-09-29 09:25:47.399403+02
c1343e23-5b88-488d-8d66-854c8062b42e	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.create	2026-09-29 09:25:47.399403+02
1e64e870-c359-46ec-bfc7-1cf6f619d491	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.edit	2026-09-29 09:25:47.399403+02
8b1594a8-766b-4fe6-bd48-3db6ac5393ee	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.delete	2026-09-29 09:25:47.399403+02
cd44a47d-f562-4fcd-bc3a-762b6b66ffc4	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.approve	2026-09-29 09:25:47.399403+02
c60b717f-c478-4163-9667-9d8a492e7dc5	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-payment.print	2026-09-29 09:25:47.399403+02
9be8be0d-9398-4707-a046-add3fc81f828	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.read	2026-09-29 09:25:47.399403+02
1464fdec-e5d5-488e-9e71-60d5a49e053d	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.create	2026-09-29 09:25:47.399403+02
971c9699-ca0a-4968-8440-ee8f5d9cfa81	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.edit	2026-09-29 09:25:47.399403+02
a3d8579d-7c3a-4dcc-98d0-75df566d6b96	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.delete	2026-09-29 09:25:47.399403+02
4e1f8328-7858-4d68-be8c-14da23d360f5	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.approve	2026-09-29 09:25:47.399403+02
e66b2bce-5cad-4fc0-a90d-33c67b9969e6	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance.print	2026-09-29 09:25:47.399403+02
fe2db934-a397-4bf1-a49d-57cc5a1ee778	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.read	2026-09-29 09:25:47.399403+02
f8bcf633-cb64-423b-8fd6-52dde15fb650	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.create	2026-09-29 09:25:47.399403+02
d1815a0c-579a-4e51-80c9-a2993f9f3f3c	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.edit	2026-09-29 09:25:47.399403+02
18359fc2-0d01-4b90-85b9-fc0ba182c1e9	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.delete	2026-09-29 09:25:47.399403+02
353aac41-6ed7-42ad-a1bd-543a7571c3c6	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.approve	2026-09-29 09:25:47.399403+02
53f43434-448c-4358-8d41-8b8f6bc5f3e1	0db77416-723d-4eb8-915c-1367c0cbe0d4	cash-bank-expense.print	2026-09-29 09:25:47.399403+02
7da6d7b2-7091-40f8-8c1d-48b3c8d9c7b9	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.read	2026-09-29 09:25:47.399403+02
a89add36-1f82-47b6-a65a-03b621406a44	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.create	2026-09-29 09:25:47.399403+02
4296c0d9-de01-4590-9f31-ea3c744887b5	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.edit	2026-09-29 09:25:47.399403+02
37a74dbc-2dea-48e7-9967-d1e113a577b1	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.delete	2026-09-29 09:25:47.399403+02
63adc7bc-59ce-4836-ab39-46a3aaf0211e	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.approve	2026-09-29 09:25:47.399403+02
a68fac53-2673-45c7-8fdc-ff89567035f2	0db77416-723d-4eb8-915c-1367c0cbe0d4	purchase-register.print	2026-09-29 09:25:47.399403+02
9cd00014-a0d5-42f9-9104-b065e96d6b61	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.read	2026-09-29 09:25:47.399403+02
886dca27-66ad-44d5-a7f6-5931d0c3f4a7	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.create	2026-09-29 09:25:47.399403+02
060124fd-6b2a-4166-ba7a-5284c53053f0	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.edit	2026-09-29 09:25:47.399403+02
31ff2efe-9b4a-46fe-87cc-d462773a6112	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.delete	2026-09-29 09:25:47.399403+02
d3b92200-54e7-4556-8105-d242987014d3	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.approve	2026-09-29 09:25:47.399403+02
a580ffaf-ebfe-46b0-9d74-befe10b69529	0db77416-723d-4eb8-915c-1367c0cbe0d4	sales-register.print	2026-09-29 09:25:47.399403+02
add94f7e-43de-4759-985d-6ad11aff99b7	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.read	2026-09-29 09:25:47.399403+02
6fc1a0d8-e7f4-46b0-afb6-5cbc89780ad3	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.create	2026-09-29 09:25:47.399403+02
00bb30b2-89c5-489c-9ea0-330f205e67ee	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.edit	2026-09-29 09:25:47.399403+02
8235483b-0f8a-40b0-a6af-04e09fa6ea3e	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.delete	2026-09-29 09:25:47.399403+02
55b721fd-d451-4b03-bcb1-006793ae2599	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.approve	2026-09-29 09:25:47.399403+02
86f13813-99c9-4e7f-99ec-2fae34f7ae9d	0db77416-723d-4eb8-915c-1367c0cbe0d4	supplier-statement.print	2026-09-29 09:25:47.399403+02
2ebfaba2-3a6a-48e0-b94a-4b83408b37cb	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.read	2026-09-29 09:25:47.399403+02
280dbd95-3ea4-4a27-bed1-5d8403b30e5a	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.create	2026-09-29 09:25:47.399403+02
e4c8c7e3-6fdd-414b-b9d7-1e4172bb86a5	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.edit	2026-09-29 09:25:47.399403+02
10a2c10a-16af-4450-8e43-008a88260054	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.delete	2026-09-29 09:25:47.399403+02
83e57311-a29a-4b32-8868-887ee5e751db	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.approve	2026-09-29 09:25:47.399403+02
7cf31c23-b204-4b54-9426-51ca970ecbaa	0db77416-723d-4eb8-915c-1367c0cbe0d4	customer-statement.print	2026-09-29 09:25:47.399403+02
b2543f23-5f35-49ad-be4d-94254cc31a38	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.read	2026-09-29 09:25:47.399403+02
b32c88de-f9c1-48ee-b9c4-9e116db1f915	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.create	2026-09-29 09:25:47.399403+02
8895dbd0-bd0b-47ca-9ea7-6a2ec55b9f99	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.edit	2026-09-29 09:25:47.399403+02
d8beca71-1571-4ee2-afba-c7b5f9416286	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.delete	2026-09-29 09:25:47.399403+02
5acde817-b2c7-42f7-aaf3-ca1ca640f842	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.approve	2026-09-29 09:25:47.399403+02
46c4a0b5-33e5-4a4a-b30f-0f066865fa4b	0db77416-723d-4eb8-915c-1367c0cbe0d4	labour-attendance-report.print	2026-09-29 09:25:47.399403+02
cff32bfe-68df-4a5f-bbd5-128b7e762ab2	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.read	2026-09-29 09:25:47.399403+02
c6f07697-a159-43a4-ab3d-9e7087442b72	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.create	2026-09-29 09:25:47.399403+02
d68ee272-6ec0-4ee3-8a70-7936738ba08b	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.edit	2026-09-29 09:25:47.399403+02
e90d71f6-3c72-4e88-9b01-5ae1c0c23b8f	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.delete	2026-09-29 09:25:47.399403+02
4319f170-47c5-425a-8c67-f244281371d0	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.approve	2026-09-29 09:25:47.399403+02
d79c0b22-6f4e-4f57-8e11-c48515ba45d2	0db77416-723d-4eb8-915c-1367c0cbe0d4	pending-dispatch.print	2026-09-29 09:25:47.399403+02
79a97286-4ad2-4383-9f06-ea0112b4cd7a	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.read	2026-09-29 09:25:47.399403+02
2b327197-82fa-4c49-bf81-d6457ae4f527	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.create	2026-09-29 09:25:47.399403+02
798ac6cc-e7c6-4910-a704-29a8687f6a99	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.edit	2026-09-29 09:25:47.399403+02
3519a530-c3f6-49bb-92bc-763490d7c5c7	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.delete	2026-09-29 09:25:47.399403+02
6f25c120-d6fd-4d8e-9bd9-13535275d28f	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.approve	2026-09-29 09:25:47.399403+02
a7255e5e-9c3d-494d-bb17-d2cb05983840	0db77416-723d-4eb8-915c-1367c0cbe0d4	profit-loss.print	2026-09-29 09:25:47.399403+02
5c45aa29-ae40-4027-8c43-7c6a96397c3a	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.read	2026-09-29 09:25:47.399403+02
79f92bd8-e61a-4e1e-8d0c-5f3c175fc3b0	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.create	2026-09-29 09:25:47.399403+02
faebb076-b0f0-4c83-b40a-874083e6aa2c	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.edit	2026-09-29 09:25:47.399403+02
e2e4f886-30fb-47c1-96d9-f713e6c66eb5	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.delete	2026-09-29 09:25:47.399403+02
d03cc31b-fd06-4dc7-bae6-f5007103aec6	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.approve	2026-09-29 09:25:47.399403+02
df0d8d94-11d3-40fc-a4a0-dbc3210f52ff	0db77416-723d-4eb8-915c-1367c0cbe0d4	outstanding.print	2026-09-29 09:25:47.399403+02
5f33c51e-f00c-4902-a83d-15d841f47ac9	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.read	2026-09-29 12:15:10.959745+02
b776e0c1-00d9-4188-81c0-43c957cd956f	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.create	2026-09-29 12:15:10.959745+02
bd02d1df-2a2d-48bc-9386-a19afebeb1a2	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.edit	2026-09-29 12:15:10.959745+02
a59b67bf-4e98-4a93-bc72-a089a6e30bf4	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.delete	2026-09-29 12:15:10.959745+02
db43ffcc-41ce-4a83-997c-a375e0e6d935	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.approve	2026-09-29 12:15:10.959745+02
ed7283bd-a027-4ddf-a68f-db3820251f45	1729e8bd-8576-4d59-9067-ebab425d94df	dashboard.print	2026-09-29 12:15:10.959745+02
14ab0ad7-73e6-4c76-aac5-ff0e6d46120f	1729e8bd-8576-4d59-9067-ebab425d94df	organization.read	2026-09-29 12:15:10.959745+02
a184a017-aa7e-4efd-959a-fe660ff856c0	1729e8bd-8576-4d59-9067-ebab425d94df	organization.create	2026-09-29 12:15:10.959745+02
6698d8fa-580b-477f-9cdd-7d28ec0e0296	1729e8bd-8576-4d59-9067-ebab425d94df	organization.edit	2026-09-29 12:15:10.959745+02
41a7ab8a-af14-4720-abf4-373d4acd6aa2	1729e8bd-8576-4d59-9067-ebab425d94df	organization.delete	2026-09-29 12:15:10.959745+02
c1f1ddf4-adb2-4a02-8fd3-a0ee87213c48	1729e8bd-8576-4d59-9067-ebab425d94df	organization.approve	2026-09-29 12:15:10.959745+02
c18fa281-dcec-4dcc-939f-9c13f71027e6	1729e8bd-8576-4d59-9067-ebab425d94df	organization.print	2026-09-29 12:15:10.959745+02
ef0b84a0-152f-4a2e-8f6c-1094188bbc14	1729e8bd-8576-4d59-9067-ebab425d94df	item.read	2026-09-29 12:15:10.959745+02
790fc328-2dba-4227-9ac5-c068509aa9a8	1729e8bd-8576-4d59-9067-ebab425d94df	item.create	2026-09-29 12:15:10.959745+02
308ddb21-4535-4a39-b5cd-e47249eaddd5	1729e8bd-8576-4d59-9067-ebab425d94df	item.edit	2026-09-29 12:15:10.959745+02
0ee90e44-c795-4923-95b6-7c1c7713ad1b	1729e8bd-8576-4d59-9067-ebab425d94df	item.delete	2026-09-29 12:15:10.959745+02
04f7a6e7-8d73-4c59-922d-adfff617c3ef	1729e8bd-8576-4d59-9067-ebab425d94df	item.approve	2026-09-29 12:15:10.959745+02
7d5192b5-6622-41ab-b43d-5b75fdcd305d	1729e8bd-8576-4d59-9067-ebab425d94df	item.print	2026-09-29 12:15:10.959745+02
5596ecd5-1d76-4c68-b4e3-3366a2bea286	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.read	2026-09-29 12:15:10.959745+02
f3d5b9be-13ca-4d79-a3fd-cd026a628329	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.create	2026-09-29 12:15:10.959745+02
98b8a29a-0124-4754-88e7-567e53464ec0	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.edit	2026-09-29 12:15:10.959745+02
5e576550-46cb-4154-a508-44a749bed93a	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.delete	2026-09-29 12:15:10.959745+02
0517b4ee-1d74-45b9-9b85-fe929911dddc	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.approve	2026-09-29 12:15:10.959745+02
a44e1739-eacc-4ea0-97c8-b88945f34aec	1729e8bd-8576-4d59-9067-ebab425d94df	gunnybag.print	2026-09-29 12:15:10.959745+02
3f2b7968-d788-4e0d-9161-1b4750e4ff1a	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.read	2026-09-29 12:15:10.959745+02
d3a84f99-4733-41c8-9afb-68697a0528e0	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.create	2026-09-29 12:15:10.959745+02
06ab7ab5-bf05-4801-a9ed-0fb6a63b8027	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.edit	2026-09-29 12:15:10.959745+02
a02d0ef7-4453-4fe7-a918-e6e7496834bb	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.delete	2026-09-29 12:15:10.959745+02
c4a68ba5-87b3-468d-a8c3-3c7eeb5a9d7f	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.approve	2026-09-29 12:15:10.959745+02
b2c77e7b-7e77-44e9-90a3-6f8d2f38b8b3	1729e8bd-8576-4d59-9067-ebab425d94df	supplier.print	2026-09-29 12:15:10.959745+02
a84223d0-0cdd-45e5-bfb9-712c8da156ac	1729e8bd-8576-4d59-9067-ebab425d94df	customer.read	2026-09-29 12:15:10.959745+02
3fc25651-d960-4e55-bde8-964816123cea	1729e8bd-8576-4d59-9067-ebab425d94df	customer.create	2026-09-29 12:15:10.959745+02
89700c21-c8b2-4218-91f9-b523ee8baec1	1729e8bd-8576-4d59-9067-ebab425d94df	customer.edit	2026-09-29 12:15:10.959745+02
b3c6be44-275a-467c-a0ca-f59b2f0b0239	1729e8bd-8576-4d59-9067-ebab425d94df	customer.delete	2026-09-29 12:15:10.959745+02
4fb76e2a-0486-4d62-ab82-49c50b21d20a	1729e8bd-8576-4d59-9067-ebab425d94df	customer.approve	2026-09-29 12:15:10.959745+02
5720944d-7594-4dde-92a2-246a5f4c5040	1729e8bd-8576-4d59-9067-ebab425d94df	customer.print	2026-09-29 12:15:10.959745+02
c544b959-7dca-4fac-8584-9d8450451b1d	1729e8bd-8576-4d59-9067-ebab425d94df	labour.read	2026-09-29 12:15:10.959745+02
c0245d7f-803a-4d68-9b5b-7cdb4c169019	1729e8bd-8576-4d59-9067-ebab425d94df	labour.create	2026-09-29 12:15:10.959745+02
af22e570-f108-415c-a6d7-7619dd30fa0f	1729e8bd-8576-4d59-9067-ebab425d94df	labour.edit	2026-09-29 12:15:10.959745+02
e0a20a6e-c940-4dce-950c-489d31ad3aff	1729e8bd-8576-4d59-9067-ebab425d94df	labour.delete	2026-09-29 12:15:10.959745+02
96f5fa42-41fe-42b0-8a07-f4f05a3043a6	1729e8bd-8576-4d59-9067-ebab425d94df	labour.approve	2026-09-29 12:15:10.959745+02
1203a59b-6ddb-4f12-87f5-31a0283363f6	1729e8bd-8576-4d59-9067-ebab425d94df	labour.print	2026-09-29 12:15:10.959745+02
8de89d90-2f8e-4032-9d2e-a81b3cb0bc42	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.read	2026-09-29 12:15:10.959745+02
ef60bdbe-9dac-4175-9f0f-af6cff732a2f	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.create	2026-09-29 12:15:10.959745+02
86475226-0e22-476b-b571-46daf90f2e33	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.edit	2026-09-29 12:15:10.959745+02
58308edb-1f81-4455-92ca-cdf7ef9853d0	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.delete	2026-09-29 12:15:10.959745+02
d3393ef0-1f53-4660-9c49-05e974706a84	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.approve	2026-09-29 12:15:10.959745+02
be73c70d-46a1-48e6-851e-b76d9e79d1e6	1729e8bd-8576-4d59-9067-ebab425d94df	bagpurchase.print	2026-09-29 12:15:10.959745+02
18a0ab83-d657-4b40-b996-9b51962ff37a	1729e8bd-8576-4d59-9067-ebab425d94df	roles.read	2026-09-29 12:15:10.959745+02
7dead1fc-7dae-45c0-be56-4fd2957f3330	1729e8bd-8576-4d59-9067-ebab425d94df	roles.create	2026-09-29 12:15:10.959745+02
b9dab44f-57b9-485c-ac61-d482b52215a5	1729e8bd-8576-4d59-9067-ebab425d94df	roles.edit	2026-09-29 12:15:10.959745+02
dd28373b-df19-4c81-913c-cbeae79d0982	1729e8bd-8576-4d59-9067-ebab425d94df	roles.delete	2026-09-29 12:15:10.959745+02
419b5af8-cdc1-47c0-86c5-f9ad159d5c82	1729e8bd-8576-4d59-9067-ebab425d94df	roles.approve	2026-09-29 12:15:10.959745+02
cac8e720-0b28-4f16-bf43-840e27fa3e21	1729e8bd-8576-4d59-9067-ebab425d94df	roles.print	2026-09-29 12:15:10.959745+02
3d2d5440-84e1-41a3-a36a-2e338f126dff	1729e8bd-8576-4d59-9067-ebab425d94df	users.read	2026-09-29 12:15:10.959745+02
74e4e5f1-0b42-4edc-81b6-bc1b051f608c	1729e8bd-8576-4d59-9067-ebab425d94df	users.create	2026-09-29 12:15:10.959745+02
b9b99d6a-5920-40c0-bdad-797f8d89e7f2	1729e8bd-8576-4d59-9067-ebab425d94df	users.edit	2026-09-29 12:15:10.959745+02
6b6dc23e-e385-43d1-a8ca-a1057a6529ca	1729e8bd-8576-4d59-9067-ebab425d94df	users.delete	2026-09-29 12:15:10.959745+02
478e1c8e-6eb9-489d-ab6e-9329661a2b77	1729e8bd-8576-4d59-9067-ebab425d94df	users.approve	2026-09-29 12:15:10.959745+02
7854e3b0-ea34-4ad2-b15c-5f29124d4aa5	1729e8bd-8576-4d59-9067-ebab425d94df	users.print	2026-09-29 12:15:10.959745+02
c28b5e3c-7a46-4381-b232-dd667dba4a14	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.read	2026-09-29 12:15:10.959745+02
022036ff-f78f-4232-82bd-d6571206ac9d	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.create	2026-09-29 12:15:10.959745+02
278bbf7d-61ed-41e3-a0ab-80a1b1b63131	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.edit	2026-09-29 12:15:10.959745+02
6e30a99b-6f5c-488b-a705-78c885e664bb	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.delete	2026-09-29 12:15:10.959745+02
2246839b-bb4e-4385-85c8-c4dda4abe9d4	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.approve	2026-09-29 12:15:10.959745+02
9f5a09f3-5dd2-4de2-833b-a59d41499237	1729e8bd-8576-4d59-9067-ebab425d94df	user-permission.print	2026-09-29 12:15:10.959745+02
f5575653-5d72-497c-b3b7-cbca027179ac	1729e8bd-8576-4d59-9067-ebab425d94df	branches.read	2026-09-29 12:15:10.959745+02
53f1dc62-bd51-4aa9-9698-247a26bb23fd	1729e8bd-8576-4d59-9067-ebab425d94df	branches.create	2026-09-29 12:15:10.959745+02
a296cfd7-bdf3-4eb1-9346-74b62920a88b	1729e8bd-8576-4d59-9067-ebab425d94df	branches.edit	2026-09-29 12:15:10.959745+02
4889e59d-9e4e-4046-b4ac-48daa742da9d	1729e8bd-8576-4d59-9067-ebab425d94df	branches.delete	2026-09-29 12:15:10.959745+02
34dfb638-ba59-4450-92a2-b5c07f3bedec	1729e8bd-8576-4d59-9067-ebab425d94df	branches.approve	2026-09-29 12:15:10.959745+02
dcadb657-3c73-41cc-b06e-3e650e3ff823	1729e8bd-8576-4d59-9067-ebab425d94df	branches.print	2026-09-29 12:15:10.959745+02
3609a604-cf87-4fa9-89e5-69bbbb572309	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.read	2026-09-29 12:15:10.959745+02
91494dc4-60bb-4d0d-956e-980f56643b96	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.create	2026-09-29 12:15:10.959745+02
efbc2d95-35e3-4d30-8c59-a22a36982ffe	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.edit	2026-09-29 12:15:10.959745+02
008316bd-6d3e-430f-b13d-5938d8f9ac8b	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.delete	2026-09-29 12:15:10.959745+02
e4eff0e4-a9ab-4aa2-b536-5f7232898dd4	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.approve	2026-09-29 12:15:10.959745+02
62c44d48-62ed-4bae-9435-b0d1b17d0f4c	1729e8bd-8576-4d59-9067-ebab425d94df	branch-master.print	2026-09-29 12:15:10.959745+02
87ba4573-23b7-4b89-ae8f-1c58eb212a03	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.read	2026-09-29 12:15:10.959745+02
919f9e63-d9ba-4661-8165-fbb6574c7632	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.create	2026-09-29 12:15:10.959745+02
c2ebad6a-ade8-4b02-a824-3f88a247e19c	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.edit	2026-09-29 12:15:10.959745+02
a815216f-2444-4991-8d11-17233e246a2b	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.delete	2026-09-29 12:15:10.959745+02
866eb73a-d71f-4468-b994-9fe57e984413	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.approve	2026-09-29 12:15:10.959745+02
e59a7eaa-deb3-4c06-9481-dabad6cc3e6b	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-order.print	2026-09-29 12:15:10.959745+02
351b9279-42f8-4e23-bd1f-0c77d13de971	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.read	2026-09-29 12:15:10.959745+02
0915c85e-c98f-45d1-99eb-983a4793db54	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.create	2026-09-29 12:15:10.959745+02
cd76a535-5666-4427-ae4a-f2d3b1fb6ad0	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.edit	2026-09-29 12:15:10.959745+02
6e564329-92d1-42cf-9524-d7392cfba328	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.delete	2026-09-29 12:15:10.959745+02
9318e9ea-0e30-481f-b608-d23b2bc48938	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.approve	2026-09-29 12:15:10.959745+02
3b9bdf28-35c6-4852-bb9c-cc2eecb258b9	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-invoice.print	2026-09-29 12:15:10.959745+02
b1798d48-8ef9-4ab7-b72b-26f8227aaa44	1729e8bd-8576-4d59-9067-ebab425d94df	sales.read	2026-09-29 12:15:10.959745+02
aad0e214-baf1-4031-89e5-56b05f328f39	1729e8bd-8576-4d59-9067-ebab425d94df	sales.create	2026-09-29 12:15:10.959745+02
d207006e-973e-4c5b-b2f1-5a08bf5cf8d3	1729e8bd-8576-4d59-9067-ebab425d94df	sales.edit	2026-09-29 12:15:10.959745+02
5cb1a692-278a-4b99-89ae-d5bbadb6c268	1729e8bd-8576-4d59-9067-ebab425d94df	sales.delete	2026-09-29 12:15:10.959745+02
9353a99e-5431-4608-98d0-7e25525f4787	1729e8bd-8576-4d59-9067-ebab425d94df	sales.approve	2026-09-29 12:15:10.959745+02
3d3d5534-5c6e-4852-96ff-6414eefb2e23	1729e8bd-8576-4d59-9067-ebab425d94df	sales.print	2026-09-29 12:15:10.959745+02
2f79e180-c611-4432-a41a-6be10f4a247c	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.read	2026-09-29 12:15:10.959745+02
a9fd07dd-be6a-40ec-b26a-3f7ddec90134	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.create	2026-09-29 12:15:10.959745+02
1f3d89e9-fc55-4ce9-9ba3-9b290a4250a5	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.edit	2026-09-29 12:15:10.959745+02
44021a18-b705-45c3-9dac-2bb2880e5c8f	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.delete	2026-09-29 12:15:10.959745+02
3b54b3bf-2927-41fd-ae79-5459618bda48	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.approve	2026-09-29 12:15:10.959745+02
d10aa783-a434-4007-8383-d3713c993be0	1729e8bd-8576-4d59-9067-ebab425d94df	loading-dispatch.print	2026-09-29 12:15:10.959745+02
ada9a739-159a-474c-9945-3930a2ab9148	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.read	2026-09-29 12:15:10.959745+02
1f389710-576d-4427-bf65-c2ca545429cd	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.create	2026-09-29 12:15:10.959745+02
45b34c07-2dbd-4df1-9aaa-a34c7e172225	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.edit	2026-09-29 12:15:10.959745+02
312d6222-f1a7-4f3e-9c17-bd6a1d8859fd	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.delete	2026-09-29 12:15:10.959745+02
74f5a2c2-0df7-4497-92df-a944eb32c994	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.approve	2026-09-29 12:15:10.959745+02
54092729-bc9f-4cd1-8a66-48bd21e380ee	1729e8bd-8576-4d59-9067-ebab425d94df	customer-receipt.print	2026-09-29 12:15:10.959745+02
8be8b9f0-529c-4125-be0f-ceb7685deffe	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.read	2026-09-29 12:15:10.959745+02
f6369b28-2ad8-4d62-882d-c8edb95066aa	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.create	2026-09-29 12:15:10.959745+02
105806b1-5d74-4a76-bce5-b4bff05c151e	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.edit	2026-09-29 12:15:10.959745+02
0b5f1092-f46e-4cf9-a55f-eeb693077f4e	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.delete	2026-09-29 12:15:10.959745+02
d97ce72d-14e7-4add-9cee-4043a8c35ff9	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.approve	2026-09-29 12:15:10.959745+02
c72794f8-e055-478c-8dc9-326f3b7e2889	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-payment.print	2026-09-29 12:15:10.959745+02
34919bd2-f0bc-4d9b-b494-2209e0f3132a	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.read	2026-09-29 12:15:10.959745+02
3881ae21-3310-4c6d-b9e7-e233634a11dd	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.create	2026-09-29 12:15:10.959745+02
1c3fb5b8-f212-438d-b9d6-e678786b7837	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.edit	2026-09-29 12:15:10.959745+02
173bf919-964b-4dcb-89a0-3a9afa84dd4e	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.delete	2026-09-29 12:15:10.959745+02
99170444-bfe3-4fda-b0ed-4f8d7263ec51	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.approve	2026-09-29 12:15:10.959745+02
0aa9e9c4-e212-4f4f-bb7c-c1572befe9ec	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance.print	2026-09-29 12:15:10.959745+02
7774cf05-2fe4-4426-aeb1-bdd4822856df	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.read	2026-09-29 12:15:10.959745+02
04a809c7-fd8f-4dda-af89-5fd8f698e0a9	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.create	2026-09-29 12:15:10.959745+02
92b610c7-7134-4987-81e6-22163c4ea53b	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.edit	2026-09-29 12:15:10.959745+02
a6dd365c-4793-4fbe-bd84-37f8e1e5a423	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.delete	2026-09-29 12:15:10.959745+02
08b06061-fe4f-41ab-841c-0c5c97df66f3	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.approve	2026-09-29 12:15:10.959745+02
406a3dcf-14a4-4394-ab68-c1289d303c62	1729e8bd-8576-4d59-9067-ebab425d94df	cash-bank-expense.print	2026-09-29 12:15:10.959745+02
f8c75bd4-07a7-4616-8f3a-2857f33125f2	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.read	2026-09-29 12:15:10.959745+02
9bbb07d0-602d-4548-902c-3c5d79c80545	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.create	2026-09-29 12:15:10.959745+02
a42550f9-8ff1-4bf3-8351-d6f358f75191	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.edit	2026-09-29 12:15:10.959745+02
b5a7bfdc-4a9c-4c6a-8cd7-0e98c312078d	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.delete	2026-09-29 12:15:10.959745+02
b61e86be-efe2-42cb-8939-d51e2da365e0	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.approve	2026-09-29 12:15:10.959745+02
bc8aab39-57a3-4f53-a94f-593e2415b03e	1729e8bd-8576-4d59-9067-ebab425d94df	purchase-register.print	2026-09-29 12:15:10.959745+02
0b9580a5-124d-48e6-bd1e-3fae644aea0f	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.read	2026-09-29 12:15:10.959745+02
ee884fa1-362c-4eb2-9e05-7166e34740ad	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.create	2026-09-29 12:15:10.959745+02
bcce7d87-ca1b-49ee-9dac-fbb48dec9676	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.edit	2026-09-29 12:15:10.959745+02
b579d0c1-5207-49da-88a7-7d03ae3fdea9	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.delete	2026-09-29 12:15:10.959745+02
076c4c94-02f7-4622-b779-e36aa6f4bf3f	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.approve	2026-09-29 12:15:10.959745+02
e20ddd96-999e-4475-a3ec-e2aa9b1af20a	1729e8bd-8576-4d59-9067-ebab425d94df	sales-register.print	2026-09-29 12:15:10.959745+02
89fb0a43-04ea-49d4-b0c6-ed9f6993efc1	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.read	2026-09-29 12:15:10.959745+02
9ec8d7ef-db54-4067-975f-045b0e216838	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.create	2026-09-29 12:15:10.959745+02
3227a5d1-2806-403f-abbe-e05055533c7b	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.edit	2026-09-29 12:15:10.959745+02
f049215c-3d67-4e70-b9bb-b969bcac861d	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.delete	2026-09-29 12:15:10.959745+02
7aa13c33-5e79-4c2f-add8-4fca20117734	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.approve	2026-09-29 12:15:10.959745+02
f6203a46-473e-45cb-9dfd-9b893ef9e443	1729e8bd-8576-4d59-9067-ebab425d94df	supplier-statement.print	2026-09-29 12:15:10.959745+02
af20595a-e294-4bd2-b0c7-19a553d5cb0a	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.read	2026-09-29 12:15:10.959745+02
52e949b3-2540-43e5-9d53-d09c8e0ed385	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.create	2026-09-29 12:15:10.959745+02
cd0fbedf-f361-4534-8738-563247f21292	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.edit	2026-09-29 12:15:10.959745+02
118ea400-386f-406b-8dcc-84f61da336df	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.delete	2026-09-29 12:15:10.959745+02
7c0402e6-dc40-4ad0-bc3d-7a47687da3ec	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.approve	2026-09-29 12:15:10.959745+02
fb25e0f1-9a2e-415c-8764-e2382ed50aa6	1729e8bd-8576-4d59-9067-ebab425d94df	customer-statement.print	2026-09-29 12:15:10.959745+02
cb91d23e-2944-42a3-b91e-827a358e06db	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.read	2026-09-29 12:15:10.959745+02
12c51edf-e1e3-4e61-bcd0-11c203061eab	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.create	2026-09-29 12:15:10.959745+02
c25ec36d-1841-4e52-911b-ecb0c150b0e5	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.edit	2026-09-29 12:15:10.959745+02
4ac6a72f-39b9-4cb1-9844-a69fa48aa6b7	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.delete	2026-09-29 12:15:10.959745+02
b684902c-e797-48ff-92e7-aa30f8c33b4a	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.approve	2026-09-29 12:15:10.959745+02
bdd8ddb9-815b-4740-887d-57f2d495e4f5	1729e8bd-8576-4d59-9067-ebab425d94df	labour-attendance-report.print	2026-09-29 12:15:10.959745+02
dd4ba4d2-1c7c-4788-8a64-dc475d55386b	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.read	2026-09-29 12:15:10.959745+02
96550ea6-c473-4415-9c6d-8859977262c2	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.create	2026-09-29 12:15:10.959745+02
1884054a-121d-46c2-bee9-f354e2343cdd	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.edit	2026-09-29 12:15:10.959745+02
e753e4ac-e5ae-4005-add4-12fcd0edf187	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.delete	2026-09-29 12:15:10.959745+02
33b54421-4cc0-466c-80d4-d34854f81179	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.approve	2026-09-29 12:15:10.959745+02
f4e0c65b-5442-4462-908e-5439dc28c169	1729e8bd-8576-4d59-9067-ebab425d94df	pending-dispatch.print	2026-09-29 12:15:10.959745+02
277e9241-c6fb-4294-8f91-1bc4d335f75a	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.read	2026-09-29 12:15:10.959745+02
555686f2-8539-43af-9f19-fedb383b9dee	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.create	2026-09-29 12:15:10.959745+02
d8137583-bd04-4a6d-afe1-39f69898d5c6	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.edit	2026-09-29 12:15:10.959745+02
8c623d42-c094-47f2-8b16-15a1543ce5d3	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.delete	2026-09-29 12:15:10.959745+02
62e24994-6f5c-4fa9-8b02-7c270c458f2c	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.approve	2026-09-29 12:15:10.959745+02
891eba2c-df7b-4a07-bfae-a2939eabd0a7	1729e8bd-8576-4d59-9067-ebab425d94df	profit-loss.print	2026-09-29 12:15:10.959745+02
09fb0bf5-f1f4-4550-8331-eddbbb33d83c	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.read	2026-09-29 12:15:10.959745+02
c50f3b68-9fd7-4840-aa3a-883b667a2c72	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.create	2026-09-29 12:15:10.959745+02
77e55678-d13b-446c-ad46-bd335e18e154	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.edit	2026-09-29 12:15:10.959745+02
bd12ec5f-1d3a-4159-8cc3-c61e8fd3f764	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.delete	2026-09-29 12:15:10.959745+02
524f29d1-ba1b-40a0-8b87-160c8c999f9f	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.approve	2026-09-29 12:15:10.959745+02
318a1e37-b519-4740-bf25-a354642160ed	1729e8bd-8576-4d59-9067-ebab425d94df	outstanding.print	2026-09-29 12:15:10.959745+02
2cd30620-b052-404e-ace6-2bbb06d63cfa	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.read	2026-09-29 15:06:10.650094+02
c9405de4-8995-4328-a816-56b4c4a757e2	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.create	2026-09-29 15:06:10.650094+02
281adb0b-859f-4c6a-9233-58bb2f1b63f1	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.edit	2026-09-29 15:06:10.650094+02
3fd78939-18f6-48af-8ce0-c827d7fed2fc	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.delete	2026-09-29 15:06:10.650094+02
e263ce24-0c0b-485a-b623-9aa870ceb7f5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.approve	2026-09-29 15:06:10.650094+02
93f75528-a8c4-4c69-8670-f0079bc18bd7	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	dashboard.print	2026-09-29 15:06:10.650094+02
03fe2a0b-5338-4b37-9d66-4ae4106bd8b4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.read	2026-09-29 15:06:10.650094+02
d19fbbef-df98-4538-ab2e-391a42484107	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.create	2026-09-29 15:06:10.650094+02
14e68cb5-3530-46b1-8f20-3da7d43beac5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.edit	2026-09-29 15:06:10.650094+02
6c3e1e5d-5a5a-4d6a-bd4b-bfc21052e2ab	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.delete	2026-09-29 15:06:10.650094+02
40a1b436-63f3-4061-ac3e-f1d3459d8178	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.approve	2026-09-29 15:06:10.650094+02
184a0637-0358-4cc7-9098-10ed442f2b8d	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	organization.print	2026-09-29 15:06:10.650094+02
39b8b902-ffa7-4577-8cd4-5b00bddfb97e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.read	2026-09-29 15:06:10.650094+02
5546dc58-c2b2-4555-8ede-8fb84b346017	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.create	2026-09-29 15:06:10.650094+02
1debd41e-ccaa-4d8d-9e5c-90d8de3410fe	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.edit	2026-09-29 15:06:10.650094+02
73f1477e-adeb-45e7-b0ec-1aa4d2b46237	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.delete	2026-09-29 15:06:10.650094+02
395bdbae-9c2c-4118-a40a-9276710700fa	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.approve	2026-09-29 15:06:10.650094+02
ddeef5bf-49ac-458a-85c3-1750021b6f51	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	item.print	2026-09-29 15:06:10.650094+02
7298258e-2d77-4592-af20-a23195ecfe68	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.read	2026-09-29 15:06:10.650094+02
164d91b9-9a78-4a62-b792-637afd5ee7ee	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.create	2026-09-29 15:06:10.650094+02
4df3031c-6b1b-44cc-9c07-e183780f3f71	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.edit	2026-09-29 15:06:10.650094+02
b2a94de8-88b5-42c7-a743-c7d98c91bd58	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.delete	2026-09-29 15:06:10.650094+02
17a826f1-fe3b-4b56-84ff-271855cd838f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.approve	2026-09-29 15:06:10.650094+02
dd82494c-45a8-4b8d-be6a-e9dacb952553	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	gunnybag.print	2026-09-29 15:06:10.650094+02
9256c355-2230-49aa-8edb-ceebd2bc399f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.read	2026-09-29 15:06:10.650094+02
df0f80af-f104-41a0-bddb-096e90e2e694	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.create	2026-09-29 15:06:10.650094+02
33da0262-c6ae-4b5a-adf3-d70edc4e95a5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.edit	2026-09-29 15:06:10.650094+02
bb19fd02-792e-4626-b312-7faba8b98d9c	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.delete	2026-09-29 15:06:10.650094+02
752e1e78-2b44-44f8-b810-f441a4d6e8f5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.approve	2026-09-29 15:06:10.650094+02
da60c087-b33f-4445-82da-55e32508accd	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier.print	2026-09-29 15:06:10.650094+02
b301d5ee-3ef0-4c91-9102-1f37a038af81	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.read	2026-09-29 15:06:10.650094+02
db83e784-8023-4b56-af51-917edf4ebb4c	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.create	2026-09-29 15:06:10.650094+02
f0805248-faad-4a59-9cd0-6b702f96ccf0	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.edit	2026-09-29 15:06:10.650094+02
89b24cc7-16a9-4745-98a3-dda3ef86330b	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.delete	2026-09-29 15:06:10.650094+02
a161d834-fc50-43ba-8cd1-9ad849bd2ab4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.approve	2026-09-29 15:06:10.650094+02
31c7fafc-28e9-40f8-80e3-cdde2fbe00d6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer.print	2026-09-29 15:06:10.650094+02
fb428d67-d56e-42ec-b3d8-ba8570d36564	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.read	2026-09-29 15:06:10.650094+02
0b8df8cc-0bdd-4b33-b503-2669b41ed880	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.create	2026-09-29 15:06:10.650094+02
6415280c-479e-43a5-af18-2b930d42fd0a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.edit	2026-09-29 15:06:10.650094+02
6d262d15-25e3-4fa0-a669-6915b0a518b7	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.delete	2026-09-29 15:06:10.650094+02
8cbc45a6-c6e0-496b-94f9-ae96473ffead	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.approve	2026-09-29 15:06:10.650094+02
19badb9a-c6f5-478d-9a18-8ab423ff7481	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour.print	2026-09-29 15:06:10.650094+02
66f28e0e-7af0-46cd-8faa-7aee9fdb2382	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.read	2026-09-29 15:06:10.650094+02
853cd013-0119-4cd5-a9dd-b7ed486179a6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.create	2026-09-29 15:06:10.650094+02
7d43a08c-a5c4-49b6-8963-fb7051590472	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.edit	2026-09-29 15:06:10.650094+02
fe7fa0e4-f913-432d-8fd6-08c9e5dfe8f6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.delete	2026-09-29 15:06:10.650094+02
fc9c408a-5641-4091-a068-ea63dc3525f4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.approve	2026-09-29 15:06:10.650094+02
4bb0dc6d-2b8e-4ec1-b32a-76a9a57877b0	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	bagpurchase.print	2026-09-29 15:06:10.650094+02
75846ffd-d583-4478-88e7-20906ee408ad	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.read	2026-09-29 15:06:10.650094+02
49f97cd0-d0e5-4f2c-b06f-8da4db6e194a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.create	2026-09-29 15:06:10.650094+02
23f5d284-a089-4431-9fe7-9b3218818d07	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.edit	2026-09-29 15:06:10.650094+02
6fe68471-5391-4555-ab2a-30050522f3f5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.delete	2026-09-29 15:06:10.650094+02
21a33332-4e64-4e29-b22c-771066fee935	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.approve	2026-09-29 15:06:10.650094+02
d8722b21-4a6e-4eac-b704-ab2cd305ad8a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	roles.print	2026-09-29 15:06:10.650094+02
787c327f-a06f-4533-a1a7-8166562e0db2	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.read	2026-09-29 15:06:10.650094+02
7aedafa1-1c6a-4811-8c20-73d4c1fbb369	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.create	2026-09-29 15:06:10.650094+02
a6b7622a-e999-4d64-92f6-5ef3fcc49f01	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.edit	2026-09-29 15:06:10.650094+02
aeb2d18c-1410-4507-9cc8-1e11ee27819a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.delete	2026-09-29 15:06:10.650094+02
23b743a9-e190-4e2b-bd94-3de301ee4c50	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.approve	2026-09-29 15:06:10.650094+02
16d4defd-552b-47c0-955b-960abed716c4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	users.print	2026-09-29 15:06:10.650094+02
423fa2e9-38a9-4676-b383-f922c052c0fa	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.read	2026-09-29 15:06:10.650094+02
f2ee7733-8a35-4f53-90c4-22bc95e9aab3	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.create	2026-09-29 15:06:10.650094+02
06a6a568-ec8c-4d2e-b4a0-e0226d125c3e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.edit	2026-09-29 15:06:10.650094+02
795ad27a-a2cc-427d-9b4d-67eaa539bd3b	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.delete	2026-09-29 15:06:10.650094+02
6aaeee01-c0ae-4d17-b43e-3e7d4e8cca7a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.approve	2026-09-29 15:06:10.650094+02
2184e6d2-ba20-4f60-bc9d-1bf7e4355a90	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	user-permission.print	2026-09-29 15:06:10.650094+02
1b67fbab-12f6-468b-840f-f6a66c5afc2a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.read	2026-09-29 15:06:10.650094+02
bed4b593-b9f6-4736-8072-51ee34a4bfbe	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.create	2026-09-29 15:06:10.650094+02
037d2f99-91dc-42f1-a594-92522cc4a6c0	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.edit	2026-09-29 15:06:10.650094+02
61d3daa5-f62c-4d93-8608-6ef3d378d759	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.delete	2026-09-29 15:06:10.650094+02
d795ed53-1fcf-40b8-8c53-8ee14c27ed20	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.approve	2026-09-29 15:06:10.650094+02
d1aed240-e276-4f2b-969d-e65d907118eb	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branches.print	2026-09-29 15:06:10.650094+02
6acc140a-9531-4c88-94d6-37f25e424d26	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.read	2026-09-29 15:06:10.650094+02
5a1de329-0f88-4518-a0f9-5af68a3c50b6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.create	2026-09-29 15:06:10.650094+02
681e2975-4522-4f1e-b60c-60e920295e35	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.edit	2026-09-29 15:06:10.650094+02
916a45c2-6816-4f29-9079-38173cec1c81	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.delete	2026-09-29 15:06:10.650094+02
844798f4-d0a0-41b5-bd6d-5ccb8197d2f8	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.approve	2026-09-29 15:06:10.650094+02
dd55a1fc-4f2b-4540-bc21-ae2c874301c9	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	branch-master.print	2026-09-29 15:06:10.650094+02
3d06c0ee-b6cb-43d4-aa4a-25ab2dddd82f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.read	2026-09-29 15:06:10.650094+02
74cddd04-b934-4dc5-8cc2-64544b8bce36	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.create	2026-09-29 15:06:10.650094+02
641d7767-87d8-4f12-8ba0-2d34dfc7ff05	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.edit	2026-09-29 15:06:10.650094+02
6a9fe738-1d97-4e21-b973-623cf42df8b5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.delete	2026-09-29 15:06:10.650094+02
24350a4a-ddf5-4892-9606-94ed42cc13aa	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.approve	2026-09-29 15:06:10.650094+02
88a4173e-d769-4ee7-b2cc-9979a7b02be7	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-order.print	2026-09-29 15:06:10.650094+02
3b3726cc-967b-4279-8f98-ad9151c9c357	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.read	2026-09-29 15:06:10.650094+02
763c6c4f-4dd6-4439-869f-1213423d7f24	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.create	2026-09-29 15:06:10.650094+02
bfea340a-31ed-44e8-a42b-33d5cb3c8fec	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.edit	2026-09-29 15:06:10.650094+02
557a149c-b5fa-4b3c-90a3-99483d1f73c5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.delete	2026-09-29 15:06:10.650094+02
59e36944-a97b-48b2-98e7-4c33556a15bb	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.approve	2026-09-29 15:06:10.650094+02
0218758b-9cf6-4383-b846-a3c4c1b7e0b8	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-invoice.print	2026-09-29 15:06:10.650094+02
c9ec4b2c-fc4a-4ee4-a335-28785e3f0fb6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.read	2026-09-29 15:06:10.650094+02
19b28893-4cdb-42e2-9616-db542263bf17	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.create	2026-09-29 15:06:10.650094+02
85007065-6f07-4828-a4d4-b0da779ba430	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.edit	2026-09-29 15:06:10.650094+02
ff9906cd-088c-4573-9f34-10a6fa1283a5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.delete	2026-09-29 15:06:10.650094+02
3c8927a1-7997-4252-9c71-1ecac17d2916	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.approve	2026-09-29 15:06:10.650094+02
aa7447b2-632b-45fa-a013-a18303e848e0	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales.print	2026-09-29 15:06:10.650094+02
79a12536-c8e9-4396-acd7-67434bc9640b	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.read	2026-09-29 15:06:10.650094+02
0269bc81-6216-4125-a1dc-3ee7e082988f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.create	2026-09-29 15:06:10.650094+02
61d7b8f2-19f0-4875-96fe-633031578a3d	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.edit	2026-09-29 15:06:10.650094+02
8207c351-4a02-49bb-bca2-b10ed43ce647	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.delete	2026-09-29 15:06:10.650094+02
c9b75c7a-5b79-40f0-a397-55018cbead3f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.approve	2026-09-29 15:06:10.650094+02
827163cf-23d1-4da1-868e-1d8fa93fa1dc	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	loading-dispatch.print	2026-09-29 15:06:10.650094+02
eb8276bf-6f92-4258-a115-24228b0d66a2	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.read	2026-09-29 15:06:10.650094+02
9df8b5b0-e55e-4ae2-86cd-acb5dfb6e455	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.create	2026-09-29 15:06:10.650094+02
ea3011c3-4c40-4bb5-b68f-0cc6457457e5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.edit	2026-09-29 15:06:10.650094+02
8ddeb01b-2d80-49ec-a72a-0c5b83359f52	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.delete	2026-09-29 15:06:10.650094+02
d8c3297e-6f6c-499f-82b5-5c1074d46880	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.approve	2026-09-29 15:06:10.650094+02
46c2215a-cdcb-420b-9a00-772cbe7de8f5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-receipt.print	2026-09-29 15:06:10.650094+02
97aad8e5-bc33-4f5d-8168-974165dd2ade	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.read	2026-09-29 15:06:10.650094+02
be7578bb-5549-407b-9a1c-55258529004f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.create	2026-09-29 15:06:10.650094+02
5e603e2b-fa99-4a3a-895c-f75515ec0a4d	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.edit	2026-09-29 15:06:10.650094+02
6440dad8-87b6-43e6-bc06-d2adfef65fee	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.delete	2026-09-29 15:06:10.650094+02
92dd66db-74bc-45f3-ad59-d55e44b90063	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.approve	2026-09-29 15:06:10.650094+02
8f7e6632-2db3-4f55-8790-13ee3015b7d1	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-payment.print	2026-09-29 15:06:10.650094+02
2dd1abb3-64f1-4de1-a211-073d5a0424b9	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.read	2026-09-29 15:06:10.650094+02
e539a7a7-0829-43e2-8153-32fbed6af7c3	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.create	2026-09-29 15:06:10.650094+02
4043948e-7f7e-4348-931e-1ea87f9785c4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.edit	2026-09-29 15:06:10.650094+02
b109baa2-a10f-4397-ba67-dbadf3c9fc4a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.delete	2026-09-29 15:06:10.650094+02
b1c2cad9-84d5-487c-9ed3-b20d14a584a7	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.approve	2026-09-29 15:06:10.650094+02
f31613cb-05a9-4ce5-ab93-6c89ae8afebd	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance.print	2026-09-29 15:06:10.650094+02
ae682e88-2d6d-4770-a399-d346194fdc78	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.read	2026-09-29 15:06:10.650094+02
4cf97c36-0a3c-43ba-a155-8dd90b7103a1	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.create	2026-09-29 15:06:10.650094+02
7bb0c098-7ef9-4205-aae4-66fc9eaba195	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.edit	2026-09-29 15:06:10.650094+02
561c4d88-4088-4c87-94c8-5f9a607bbd80	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.delete	2026-09-29 15:06:10.650094+02
7f3ada1c-a134-41e7-91bd-d4d5b54f8d4e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.approve	2026-09-29 15:06:10.650094+02
0919359c-0d2f-4bb1-8e55-b65c7845ab7e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	cash-bank-expense.print	2026-09-29 15:06:10.650094+02
c29fd44c-27f2-4cd9-b724-be7904da35e2	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.read	2026-09-29 15:06:10.650094+02
b3a3e450-1694-4932-b9c0-63a55a6903d0	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.create	2026-09-29 15:06:10.650094+02
32fa401c-0d5b-489a-8951-cf2c5a35d86a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.edit	2026-09-29 15:06:10.650094+02
9b12e31f-c7b4-4493-91f5-b2ca84e663bf	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.delete	2026-09-29 15:06:10.650094+02
d03c0db2-85f7-401f-b303-5e5b2d38c17a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.approve	2026-09-29 15:06:10.650094+02
aa3d51d7-3dc6-47a1-9fb0-509bc1de59e6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	purchase-register.print	2026-09-29 15:06:10.650094+02
9e37f8a1-cf79-489a-89b3-d0ead6e93694	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.read	2026-09-29 15:06:10.650094+02
5d330387-6568-49cd-b86b-2d8d96bfe387	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.create	2026-09-29 15:06:10.650094+02
90ea9e0a-7fdd-4907-80ee-39e18be56848	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.edit	2026-09-29 15:06:10.650094+02
f8d33249-9905-4deb-9bd8-1315b42103f4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.delete	2026-09-29 15:06:10.650094+02
60ffc659-642d-4ee3-b49a-17c91783181b	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.approve	2026-09-29 15:06:10.650094+02
f8551e55-9dcf-42d2-a629-2f605f18f17f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	sales-register.print	2026-09-29 15:06:10.650094+02
902193e3-0a88-4f76-b1ca-61e3ded7ebd7	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.read	2026-09-29 15:06:10.650094+02
f9eae384-1a7e-48a5-af69-121810b1487e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.create	2026-09-29 15:06:10.650094+02
b8121ca3-3bb3-4d7a-8b8b-9bc6f90a9c65	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.edit	2026-09-29 15:06:10.650094+02
a291734e-9232-4bfb-a35e-b80cc40d6013	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.delete	2026-09-29 15:06:10.650094+02
96d84d0e-642a-4d87-b735-1f5be3ea45ef	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.approve	2026-09-29 15:06:10.650094+02
783ac89a-cee7-422a-a28e-a7f9d9d5b987	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	supplier-statement.print	2026-09-29 15:06:10.650094+02
7af71655-422b-47a9-b263-6e200ece5597	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.read	2026-09-29 15:06:10.650094+02
d8851534-fcc6-4d43-b774-bdbecbcfd51e	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.create	2026-09-29 15:06:10.650094+02
a416bd5c-1159-4a1e-b70c-0825e1af5319	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.edit	2026-09-29 15:06:10.650094+02
ebf6f4b2-8908-4a80-9922-95bc9249b0ea	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.delete	2026-09-29 15:06:10.650094+02
e18e5e74-6bad-4aa3-8d1e-fd1af8875984	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.approve	2026-09-29 15:06:10.650094+02
f927fd35-a2b9-4a03-b57e-5b673c0eeebf	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	customer-statement.print	2026-09-29 15:06:10.650094+02
4346b4bb-4350-4c1e-9e31-f785ebaa39e4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.read	2026-09-29 15:06:10.650094+02
8a865ff1-2329-45f3-9d8d-c0a62b7fd4b9	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.create	2026-09-29 15:06:10.650094+02
37d1acf5-f011-47fc-b175-c2d1e6398953	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.edit	2026-09-29 15:06:10.650094+02
5b334222-0f52-4e23-b9b4-371887c2a7e9	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.delete	2026-09-29 15:06:10.650094+02
865bcc57-bae3-441e-9bfc-a0816b44ae54	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.approve	2026-09-29 15:06:10.650094+02
1d549d19-d3b1-46dc-8233-db2c190a877f	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	labour-attendance-report.print	2026-09-29 15:06:10.650094+02
ee33ae57-8b74-42d5-bcb7-7aceedf1215a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.read	2026-09-29 15:06:10.650094+02
7dc8960a-3db3-4cf8-8b9e-7ed42c71f351	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.create	2026-09-29 15:06:10.650094+02
ec67402a-2746-4b00-92a6-f5d1c72e915a	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.edit	2026-09-29 15:06:10.650094+02
d5aee156-88d5-42e5-bf9c-b5e2cac57736	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.delete	2026-09-29 15:06:10.650094+02
74c6a427-0b37-488b-8f65-6953381a28cc	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.approve	2026-09-29 15:06:10.650094+02
91a74fd6-e136-46b5-a334-02fee976b16d	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	pending-dispatch.print	2026-09-29 15:06:10.650094+02
7c29a363-23a9-4b7e-a230-92312913e54d	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.read	2026-09-29 15:06:10.650094+02
6c47f2b7-3652-43f5-9057-ef2d705f3fde	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.create	2026-09-29 15:06:10.650094+02
eb8084a8-8df2-4917-a5c8-115067879ab4	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.edit	2026-09-29 15:06:10.650094+02
e98e3b2c-be9a-49a2-a310-25f52742fbe6	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.delete	2026-09-29 15:06:10.650094+02
b03d0529-2624-4a8b-a7eb-c08780274b04	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.approve	2026-09-29 15:06:10.650094+02
aceef546-3683-4baf-9dd4-7f9caad8a043	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	profit-loss.print	2026-09-29 15:06:10.650094+02
1c30e640-31fe-44f9-a2a1-ea1308a8525b	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.read	2026-09-29 15:06:10.650094+02
e21f3a62-d954-4cf6-bd8e-2aa6eeb38c77	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.create	2026-09-29 15:06:10.650094+02
e4d4994c-8505-4df9-ad97-293f2ac699bb	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.edit	2026-09-29 15:06:10.650094+02
e9d6a1a1-8591-41c9-a5f1-7664342ab79c	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.delete	2026-09-29 15:06:10.650094+02
97da8898-32a7-4962-a6dd-933693f58dcd	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.approve	2026-09-29 15:06:10.650094+02
e72eaeb9-8bc6-4b39-b646-9c509d08dcd5	bc050983-78cc-4bb0-ade9-8fedcb6a6aec	outstanding.print	2026-09-29 15:06:10.650094+02
e12f06eb-3e18-4d03-88c5-28daf7353805	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.read	2026-09-30 06:50:09.730008+02
900fa30b-fd06-470a-bb10-f83ace17fa1c	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.create	2026-09-30 06:50:09.730008+02
aeb74f52-bb65-4e7b-aa73-ba78672025db	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.edit	2026-09-30 06:50:09.730008+02
0a9f6147-237a-48bf-a066-08b3ad05277e	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.delete	2026-09-30 06:50:09.730008+02
55bf0f7b-faad-40a7-9bdd-00a8ad96907f	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.approve	2026-09-30 06:50:09.730008+02
4a8ba8c4-d17c-4567-a083-c208f2099ca8	39e47100-5e34-4648-a97f-adf09dd5b499	dashboard.print	2026-09-30 06:50:09.730008+02
0b1812c8-8885-40a1-8fe1-18ec3f59962b	39e47100-5e34-4648-a97f-adf09dd5b499	organization.read	2026-09-30 06:50:09.730008+02
25289a69-7aaf-4a10-bb57-d8d7cb35dd37	39e47100-5e34-4648-a97f-adf09dd5b499	organization.create	2026-09-30 06:50:09.730008+02
76d498dd-106f-4964-82d0-1dea2f875d57	39e47100-5e34-4648-a97f-adf09dd5b499	organization.edit	2026-09-30 06:50:09.730008+02
41a16e68-34b7-4c7f-9a21-d5527a7038bb	39e47100-5e34-4648-a97f-adf09dd5b499	organization.delete	2026-09-30 06:50:09.730008+02
bf4f2000-6ecc-4547-9fea-686fcab39300	39e47100-5e34-4648-a97f-adf09dd5b499	organization.approve	2026-09-30 06:50:09.730008+02
8682f29b-7a42-4341-8eed-d38fa22b282e	39e47100-5e34-4648-a97f-adf09dd5b499	organization.print	2026-09-30 06:50:09.730008+02
b59cd981-67ba-4a1f-afb1-41b259aa6f9c	39e47100-5e34-4648-a97f-adf09dd5b499	item.read	2026-09-30 06:50:09.730008+02
220b9ca3-cefd-4398-b547-b4c368e0fe97	39e47100-5e34-4648-a97f-adf09dd5b499	item.create	2026-09-30 06:50:09.730008+02
b1c5e721-51ef-41a7-a2b0-dc527562941f	39e47100-5e34-4648-a97f-adf09dd5b499	item.edit	2026-09-30 06:50:09.730008+02
a39f53bb-7339-4eec-8de4-a7ac447b6c80	39e47100-5e34-4648-a97f-adf09dd5b499	item.delete	2026-09-30 06:50:09.730008+02
2d867ce6-6568-4034-823e-ea9d52b9b1fa	39e47100-5e34-4648-a97f-adf09dd5b499	item.approve	2026-09-30 06:50:09.730008+02
32dfcb5a-2635-48c0-a9be-d3c1c83c633b	39e47100-5e34-4648-a97f-adf09dd5b499	item.print	2026-09-30 06:50:09.730008+02
e2f3d12b-e551-4be8-8c2f-7aac57067e59	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.read	2026-09-30 06:50:09.730008+02
a1d435fe-5b86-4e1b-9ecf-907157388000	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.create	2026-09-30 06:50:09.730008+02
14e5530a-c81d-4a57-848d-daf8bcf24ce4	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.edit	2026-09-30 06:50:09.730008+02
51da0230-873e-42b6-947c-ca39b5f93028	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.delete	2026-09-30 06:50:09.730008+02
1d8c9d07-ab16-4897-a8e4-4cbbb0d9335c	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.approve	2026-09-30 06:50:09.730008+02
ece9cc11-26d8-4a3a-bf59-0bafd08a6e94	39e47100-5e34-4648-a97f-adf09dd5b499	gunnybag.print	2026-09-30 06:50:09.730008+02
5fce461a-106c-4c4f-88f4-7804edf20b3d	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.read	2026-09-30 06:50:09.730008+02
80dfaa86-72dd-4fcf-a564-0ee576c69ac4	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.create	2026-09-30 06:50:09.730008+02
9da4c309-1cde-4050-a5fe-b0a3cf53f06c	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.edit	2026-09-30 06:50:09.730008+02
2d2f6c7f-279a-4b45-8362-7d09639d9418	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.delete	2026-09-30 06:50:09.730008+02
16870f57-2b97-42bd-a05c-f16f7f0dfe7b	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.approve	2026-09-30 06:50:09.730008+02
bf0f54e2-7226-4c89-85b7-c2c5e24f2fbe	39e47100-5e34-4648-a97f-adf09dd5b499	supplier.print	2026-09-30 06:50:09.730008+02
ed0b1aa7-0719-4f08-9169-f3f72d5a56d1	39e47100-5e34-4648-a97f-adf09dd5b499	customer.read	2026-09-30 06:50:09.730008+02
447d7b6a-5e41-4469-8b7e-62c1bfd3f2da	39e47100-5e34-4648-a97f-adf09dd5b499	customer.create	2026-09-30 06:50:09.730008+02
acc871ba-4fa2-475b-9005-a9b75d73ba38	39e47100-5e34-4648-a97f-adf09dd5b499	customer.edit	2026-09-30 06:50:09.730008+02
bc2cfb85-719f-44a1-929d-2bfcd3426b05	39e47100-5e34-4648-a97f-adf09dd5b499	customer.delete	2026-09-30 06:50:09.730008+02
265d055a-a55c-488f-9a83-0cef12685bf1	39e47100-5e34-4648-a97f-adf09dd5b499	customer.approve	2026-09-30 06:50:09.730008+02
702f382a-fc88-45df-8bb7-c96f9c9b46ac	39e47100-5e34-4648-a97f-adf09dd5b499	customer.print	2026-09-30 06:50:09.730008+02
bf90283e-85a4-45b3-9b68-3cc494eb3930	39e47100-5e34-4648-a97f-adf09dd5b499	labour.read	2026-09-30 06:50:09.730008+02
b81fd8ca-affa-4bab-abfc-240624c018a2	39e47100-5e34-4648-a97f-adf09dd5b499	labour.create	2026-09-30 06:50:09.730008+02
4498a975-f2a3-484e-b16b-af8e26c8a0b8	39e47100-5e34-4648-a97f-adf09dd5b499	labour.edit	2026-09-30 06:50:09.730008+02
f1c5acbc-37db-4602-9110-c7faa165ec5b	39e47100-5e34-4648-a97f-adf09dd5b499	labour.delete	2026-09-30 06:50:09.730008+02
e5700d03-582f-4ba8-86b4-1c1b663cd72a	39e47100-5e34-4648-a97f-adf09dd5b499	labour.approve	2026-09-30 06:50:09.730008+02
263dd278-47cb-4f7f-8b13-5f8e373e2f34	39e47100-5e34-4648-a97f-adf09dd5b499	labour.print	2026-09-30 06:50:09.730008+02
5480e11a-8165-46cf-9762-11040f1f486b	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.read	2026-09-30 06:50:09.730008+02
86e77f7f-0966-4236-a987-b405dd5dff6a	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.create	2026-09-30 06:50:09.730008+02
6e9b0dae-4ea4-4609-aa38-0902bb1dfdf8	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.edit	2026-09-30 06:50:09.730008+02
706592cf-01cd-4c1a-b4d1-f2c3c3c38795	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.delete	2026-09-30 06:50:09.730008+02
92b98d10-9e68-454a-a266-fefeb5741ff1	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.approve	2026-09-30 06:50:09.730008+02
c0d4d013-ccc7-42ab-ad8c-51185c623475	39e47100-5e34-4648-a97f-adf09dd5b499	bagpurchase.print	2026-09-30 06:50:09.730008+02
a56dd170-99b7-4e5e-8e9e-d62adebf2ac3	39e47100-5e34-4648-a97f-adf09dd5b499	roles.read	2026-09-30 06:50:09.730008+02
b5fe9ddb-32ee-429b-8f92-b8559d8a6cb2	39e47100-5e34-4648-a97f-adf09dd5b499	roles.create	2026-09-30 06:50:09.730008+02
358a5a71-c7e8-4674-a789-b0dd5693207c	39e47100-5e34-4648-a97f-adf09dd5b499	roles.edit	2026-09-30 06:50:09.730008+02
1b474389-7624-4b64-8939-b7fe8343e434	39e47100-5e34-4648-a97f-adf09dd5b499	roles.delete	2026-09-30 06:50:09.730008+02
feffa13a-7b95-42a6-a852-f424286308c8	39e47100-5e34-4648-a97f-adf09dd5b499	roles.approve	2026-09-30 06:50:09.730008+02
d5b4708f-3236-4118-8db8-2f34262aead6	39e47100-5e34-4648-a97f-adf09dd5b499	roles.print	2026-09-30 06:50:09.730008+02
954b1499-1b42-4c82-8613-65d2893f0c2c	39e47100-5e34-4648-a97f-adf09dd5b499	users.read	2026-09-30 06:50:09.730008+02
3aefaf97-d505-470f-9b79-c015e2713c6d	39e47100-5e34-4648-a97f-adf09dd5b499	users.create	2026-09-30 06:50:09.730008+02
d66be2ce-a61a-4487-bf24-6d38008f52f1	39e47100-5e34-4648-a97f-adf09dd5b499	users.edit	2026-09-30 06:50:09.730008+02
d4eeb089-74f1-4f5b-a55a-376006d21f77	39e47100-5e34-4648-a97f-adf09dd5b499	users.delete	2026-09-30 06:50:09.730008+02
f66375c7-8157-4707-ba66-a604e229eb9d	39e47100-5e34-4648-a97f-adf09dd5b499	users.approve	2026-09-30 06:50:09.730008+02
5e2395fe-cf20-4340-8549-f826cc2bda37	39e47100-5e34-4648-a97f-adf09dd5b499	users.print	2026-09-30 06:50:09.730008+02
36e9dbd7-dbf7-440c-9fb5-20bdc8fc7d03	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.read	2026-09-30 06:50:09.730008+02
5970d633-1dfd-4bee-80cc-3700a272d623	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.create	2026-09-30 06:50:09.730008+02
e59d4165-ecc0-4f1e-be83-1ba32d20bd69	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.edit	2026-09-30 06:50:09.730008+02
7cbb9c5a-46cc-408a-b4c6-a3116c4c99e5	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.delete	2026-09-30 06:50:09.730008+02
f4b88c79-fd8b-43fb-a925-4e78b119df1f	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.approve	2026-09-30 06:50:09.730008+02
5a0bc328-a6db-4995-ad50-d7d4037e884b	39e47100-5e34-4648-a97f-adf09dd5b499	user-permission.print	2026-09-30 06:50:09.730008+02
d6b8fc00-733f-44b2-a1bb-96b0ef6d013c	39e47100-5e34-4648-a97f-adf09dd5b499	branches.read	2026-09-30 06:50:09.730008+02
bce9413c-334d-4088-a4da-9f766a6e2d18	39e47100-5e34-4648-a97f-adf09dd5b499	branches.create	2026-09-30 06:50:09.730008+02
b8307552-efa8-47bd-b69d-7341c8b46f92	39e47100-5e34-4648-a97f-adf09dd5b499	branches.edit	2026-09-30 06:50:09.730008+02
b0b4d54c-c747-4b31-93cd-1df72c8ef50c	39e47100-5e34-4648-a97f-adf09dd5b499	branches.delete	2026-09-30 06:50:09.730008+02
24306fce-48b3-42d7-928b-fdbf6c4e24ca	39e47100-5e34-4648-a97f-adf09dd5b499	branches.approve	2026-09-30 06:50:09.730008+02
afb4a6fa-9419-420d-8707-693760861310	39e47100-5e34-4648-a97f-adf09dd5b499	branches.print	2026-09-30 06:50:09.730008+02
104a04c7-de62-4ead-b66b-9cc4d72cbd7d	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.read	2026-09-30 06:50:09.730008+02
84303a43-cec5-4b7b-88c2-64c86cc7bc30	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.create	2026-09-30 06:50:09.730008+02
c540547c-e7da-4dbd-aadf-093adc38d525	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.edit	2026-09-30 06:50:09.730008+02
24476530-a7d8-45d5-a0a8-d14844e0f91f	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.delete	2026-09-30 06:50:09.730008+02
e45efcc9-59d8-4f99-bc5b-d3d3f2980886	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.approve	2026-09-30 06:50:09.730008+02
74c0e51b-00f4-407e-a90f-1356499ab883	39e47100-5e34-4648-a97f-adf09dd5b499	branch-master.print	2026-09-30 06:50:09.730008+02
988e2e96-7810-44dc-84a8-dbf83cbd491e	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.read	2026-09-30 06:50:09.730008+02
18b4a3cd-d1ac-466b-8721-09f2ab3eb215	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.create	2026-09-30 06:50:09.730008+02
7a49b9b3-082f-46bf-8020-8cfe0723a4f5	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.edit	2026-09-30 06:50:09.730008+02
427ac83d-1bbe-4d98-9877-2f02d44b6f6c	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.delete	2026-09-30 06:50:09.730008+02
71eeda98-9926-417f-806b-cd97b78eec32	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.approve	2026-09-30 06:50:09.730008+02
2323d5eb-7bde-41ff-8644-8f005d627d49	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-order.print	2026-09-30 06:50:09.730008+02
7c4bc47a-7115-460d-9b3f-b8771f6a5af2	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.read	2026-09-30 06:50:09.730008+02
78ce6924-dbb8-4ce3-a505-ff4bab2448a2	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.create	2026-09-30 06:50:09.730008+02
856d1ad6-a164-40ba-bd01-7506e90d8977	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.edit	2026-09-30 06:50:09.730008+02
d21c30fa-b821-4b62-b5bf-72acfe156d6c	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.delete	2026-09-30 06:50:09.730008+02
8b9b6233-43fd-4d94-873c-de74e3f6b9b4	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.approve	2026-09-30 06:50:09.730008+02
6e67325f-3aca-41e9-9328-e8052bc7e566	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-invoice.print	2026-09-30 06:50:09.730008+02
7272846b-2511-494e-9f48-9a1092f03297	39e47100-5e34-4648-a97f-adf09dd5b499	sales.read	2026-09-30 06:50:09.730008+02
9c84b351-4a9a-412f-8f37-dff03cb69046	39e47100-5e34-4648-a97f-adf09dd5b499	sales.create	2026-09-30 06:50:09.730008+02
e0cb0058-4ccf-407e-b151-e5418f876e8c	39e47100-5e34-4648-a97f-adf09dd5b499	sales.edit	2026-09-30 06:50:09.730008+02
03fc37c6-0725-4a2e-b5c2-089593a7ad74	39e47100-5e34-4648-a97f-adf09dd5b499	sales.delete	2026-09-30 06:50:09.730008+02
f6b3411b-e43c-4506-819b-46e00b546d1b	39e47100-5e34-4648-a97f-adf09dd5b499	sales.approve	2026-09-30 06:50:09.730008+02
1b8829db-10bd-4eea-81bf-f31092764b32	39e47100-5e34-4648-a97f-adf09dd5b499	sales.print	2026-09-30 06:50:09.730008+02
e655579a-557a-42c0-b3ba-f062d9313b52	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.read	2026-09-30 06:50:09.730008+02
442fde3f-9689-495b-a22f-bff72dbba6a0	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.create	2026-09-30 06:50:09.730008+02
b25de216-a99a-461e-917e-3e83779cd634	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.edit	2026-09-30 06:50:09.730008+02
b5e7dfe2-353c-4d16-b862-f4447bda4349	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.delete	2026-09-30 06:50:09.730008+02
251d0b53-0e32-4b22-ac92-1559be3a82cf	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.approve	2026-09-30 06:50:09.730008+02
494942ae-0169-4f00-a697-938580b2e675	39e47100-5e34-4648-a97f-adf09dd5b499	loading-dispatch.print	2026-09-30 06:50:09.730008+02
df12f218-bdc7-4c17-aed8-86f9acadcb32	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.read	2026-09-30 06:50:09.730008+02
71bc1761-5f38-47e4-af3c-8757a1fc39fc	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.create	2026-09-30 06:50:09.730008+02
c0482c00-60c1-4195-8681-49983e4a5464	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.edit	2026-09-30 06:50:09.730008+02
5ecec891-cbd3-4648-bef5-8f7fa5af1abe	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.delete	2026-09-30 06:50:09.730008+02
0e4b7155-b012-47bf-a75d-7e38b41311a1	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.approve	2026-09-30 06:50:09.730008+02
c6f19d9b-f048-4541-b69d-e8a78f9f9309	39e47100-5e34-4648-a97f-adf09dd5b499	customer-receipt.print	2026-09-30 06:50:09.730008+02
c6553d03-49e7-4579-b0c2-62da56b7babe	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.read	2026-09-30 06:50:09.730008+02
692c8be1-03a1-4f17-a51e-91f3c717ad66	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.create	2026-09-30 06:50:09.730008+02
d28cae9b-360c-4ab9-8a91-ea1c95764375	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.edit	2026-09-30 06:50:09.730008+02
a717f33b-bef0-4b6c-9ecf-b4807dd3b74a	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.delete	2026-09-30 06:50:09.730008+02
42bfb795-b9bf-48d7-9542-6feabf516c26	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.approve	2026-09-30 06:50:09.730008+02
7bf307d1-d382-4f71-a1d8-36aa2b1450c2	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-payment.print	2026-09-30 06:50:09.730008+02
63c40cce-afb8-4ecf-b14b-a681acf454ae	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.read	2026-09-30 06:50:09.730008+02
9a96e58a-070a-4564-a3e8-ccf9ce16459f	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.create	2026-09-30 06:50:09.730008+02
ca337fa5-bb7a-420a-8015-8149cb72e2de	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.edit	2026-09-30 06:50:09.730008+02
a86fcaf1-9b36-4ec2-aeac-c30a1ca0cc9c	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.delete	2026-09-30 06:50:09.730008+02
2c9dcfcb-de11-436b-a299-c39b80d5f2cc	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.approve	2026-09-30 06:50:09.730008+02
f6c46caa-5fb2-41d7-bdf4-ef4d931abc7b	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance.print	2026-09-30 06:50:09.730008+02
6a94ec21-24cf-49cf-820f-172bcb53587a	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.read	2026-09-30 06:50:09.730008+02
916986dc-c426-4c9e-bca4-f088ae702629	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.create	2026-09-30 06:50:09.730008+02
1e11c226-7647-458a-bb44-2c0e57a6b681	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.edit	2026-09-30 06:50:09.730008+02
d32139de-e472-4c80-97c8-9e3f6400fd74	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.delete	2026-09-30 06:50:09.730008+02
e5e428fd-8417-443a-a358-8b3355883178	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.approve	2026-09-30 06:50:09.730008+02
f9d9ca8c-ac25-432e-b083-63586639e3e5	39e47100-5e34-4648-a97f-adf09dd5b499	cash-bank-expense.print	2026-09-30 06:50:09.730008+02
74dea74a-1e15-440f-8ed2-ec0471cc4960	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.read	2026-09-30 06:50:09.730008+02
f8f72711-7eb8-4e4b-b969-d52a3959e2bf	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.create	2026-09-30 06:50:09.730008+02
9cbaee97-151c-4323-b9d1-32fdb3c44087	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.edit	2026-09-30 06:50:09.730008+02
c2a1b508-97f3-4a83-9cce-08b7089cf225	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.delete	2026-09-30 06:50:09.730008+02
17b085ff-435c-43b9-9453-d9d0c487389f	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.approve	2026-09-30 06:50:09.730008+02
9cc33c5a-07cb-4c7c-a7a8-1aa516176d07	39e47100-5e34-4648-a97f-adf09dd5b499	purchase-register.print	2026-09-30 06:50:09.730008+02
d70e4e06-fb6d-462a-a556-ed1312faa5c1	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.read	2026-09-30 06:50:09.730008+02
ca82f44a-7bab-4b13-8351-82b903373fa6	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.create	2026-09-30 06:50:09.730008+02
59ea86f7-7ed7-41bc-b545-ff7cde1187c3	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.edit	2026-09-30 06:50:09.730008+02
c8dfcdc5-137b-4cf1-b468-3da4ab55e41f	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.delete	2026-09-30 06:50:09.730008+02
9209a88e-77ce-4555-be9d-7798b445a4f6	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.approve	2026-09-30 06:50:09.730008+02
15432a85-ca94-42a1-a248-cc8ab7d52cd7	39e47100-5e34-4648-a97f-adf09dd5b499	sales-register.print	2026-09-30 06:50:09.730008+02
99272e40-aa09-41fd-9901-5aaa28b0c4c2	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.read	2026-09-30 06:50:09.730008+02
b1862819-99c7-48c7-b7d2-99e1a118e93c	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.create	2026-09-30 06:50:09.730008+02
bf1de2a1-cac8-4f51-8a79-8ce3c0e4e8ab	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.edit	2026-09-30 06:50:09.730008+02
e7adacd8-e851-4503-ae54-10bcb9c25e39	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.delete	2026-09-30 06:50:09.730008+02
053bb103-d829-4394-a83a-a1d057539342	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.approve	2026-09-30 06:50:09.730008+02
4e0a589e-7d96-427a-8827-07bbae09c064	39e47100-5e34-4648-a97f-adf09dd5b499	supplier-statement.print	2026-09-30 06:50:09.730008+02
64a7415f-1370-4503-8205-c07196a1ef40	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.read	2026-09-30 06:50:09.730008+02
50d33603-8699-42a4-87d0-e16b8e7758d9	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.create	2026-09-30 06:50:09.730008+02
4bd7dee7-08f2-4141-9cec-ed69780514e6	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.edit	2026-09-30 06:50:09.730008+02
103f78dc-9c05-4682-b3d8-405f3187c595	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.delete	2026-09-30 06:50:09.730008+02
3303275d-d756-4c2b-a441-78155a0eaf9f	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.approve	2026-09-30 06:50:09.730008+02
4fc29e80-9663-4978-8323-7b6834bb9b09	39e47100-5e34-4648-a97f-adf09dd5b499	customer-statement.print	2026-09-30 06:50:09.730008+02
e46c198d-9851-4866-8b23-2789008e1412	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.read	2026-09-30 06:50:09.730008+02
5bb83dfa-6dde-485b-b908-d6f3ea8e4220	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.create	2026-09-30 06:50:09.730008+02
22420632-ff91-4b67-952f-56727aec8fda	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.edit	2026-09-30 06:50:09.730008+02
8f73f747-6882-4a17-a120-1b35ca0311ab	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.delete	2026-09-30 06:50:09.730008+02
20ff15f4-cf58-421b-96c9-9f7c93fbe493	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.approve	2026-09-30 06:50:09.730008+02
a0e052fe-0671-46b0-aa39-1868c6e6b1c9	39e47100-5e34-4648-a97f-adf09dd5b499	labour-attendance-report.print	2026-09-30 06:50:09.730008+02
bff8e065-247a-403d-bee7-22db31cad3c3	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.read	2026-09-30 06:50:09.730008+02
1b8e374c-86ac-4c73-873d-8c7f81485e3c	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.create	2026-09-30 06:50:09.730008+02
c3a2c35f-14b4-4208-a523-be45e34c4a98	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.edit	2026-09-30 06:50:09.730008+02
7b2e6e2e-b8a1-4713-b182-478262ddb0fb	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.delete	2026-09-30 06:50:09.730008+02
f1c843ca-2572-4492-b230-d59bafc7cc1b	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.approve	2026-09-30 06:50:09.730008+02
a6e492c3-92d1-4fb8-bf07-3e00ed25f8d6	39e47100-5e34-4648-a97f-adf09dd5b499	pending-dispatch.print	2026-09-30 06:50:09.730008+02
812556a7-89c5-4ba3-9ae7-6551a61f62ac	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.read	2026-09-30 06:50:09.730008+02
555b4186-e90e-436b-8c5b-c773f971c269	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.create	2026-09-30 06:50:09.730008+02
2e39edab-1465-40d0-82ec-2a6b5f9798d2	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.edit	2026-09-30 06:50:09.730008+02
bc193267-8122-42a0-bfc4-661f3cdc028d	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.delete	2026-09-30 06:50:09.730008+02
732f559b-6a51-4008-93bb-6d0472ad0f6f	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.approve	2026-09-30 06:50:09.730008+02
7d5df5aa-562c-4df4-91f9-3ff5b929ec7c	39e47100-5e34-4648-a97f-adf09dd5b499	profit-loss.print	2026-09-30 06:50:09.730008+02
848a9622-7781-4e53-bade-8dcb8e128b5b	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.read	2026-09-30 06:50:09.730008+02
e79a77ab-a0c3-4a7b-9538-71ce41908077	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.create	2026-09-30 06:50:09.730008+02
0533dbb8-543b-47d9-bbd2-f1dc4afef60c	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.edit	2026-09-30 06:50:09.730008+02
117ddeca-0617-4e74-9b13-f4a7ef0fe10b	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.delete	2026-09-30 06:50:09.730008+02
f55629ab-c09d-4a40-a3ab-eb739562c9c4	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.approve	2026-09-30 06:50:09.730008+02
f4f5ebcf-82fe-4923-aaf8-95f3dd05658f	39e47100-5e34-4648-a97f-adf09dd5b499	outstanding.print	2026-09-30 06:50:09.730008+02
fdf546a0-94f1-434d-97bc-4e98f000d1ab	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.read	2026-09-30 06:56:04.591103+02
dabb1eb2-2be9-4ad0-b757-2463cad2cf9e	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.create	2026-09-30 06:56:04.591103+02
699fd9e9-7e2c-4982-9c6b-79b242f5b96b	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.edit	2026-09-30 06:56:04.591103+02
bc187e34-b6ca-427a-9856-7d846d564dd8	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.delete	2026-09-30 06:56:04.591103+02
e7c5974f-9c39-4179-9881-f622084a203c	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.approve	2026-09-30 06:56:04.591103+02
22f9b3fb-c878-4a47-b58d-6bf4e1a987bb	c423a1f7-0205-4a7d-948e-459578c0b125	dashboard.print	2026-09-30 06:56:04.591103+02
9d8288d6-4951-4ad0-9a3a-5bc65e06296f	c423a1f7-0205-4a7d-948e-459578c0b125	organization.read	2026-09-30 06:56:04.591103+02
03f3258d-b279-452e-ad48-f892bd66ec72	c423a1f7-0205-4a7d-948e-459578c0b125	organization.create	2026-09-30 06:56:04.591103+02
ede0c573-c360-4bc9-ac36-2355f42f92b7	c423a1f7-0205-4a7d-948e-459578c0b125	organization.edit	2026-09-30 06:56:04.591103+02
91d86b18-af7a-488d-9df6-c649772c6949	c423a1f7-0205-4a7d-948e-459578c0b125	organization.delete	2026-09-30 06:56:04.591103+02
4ded6df6-cf1c-454c-b008-edff2e963a44	c423a1f7-0205-4a7d-948e-459578c0b125	organization.approve	2026-09-30 06:56:04.591103+02
564d7821-d9f7-47f5-9bd8-b83d0b9b766e	c423a1f7-0205-4a7d-948e-459578c0b125	organization.print	2026-09-30 06:56:04.591103+02
82bee2ab-e18d-464b-8a53-cd3a6dd25c43	c423a1f7-0205-4a7d-948e-459578c0b125	item.read	2026-09-30 06:56:04.591103+02
2d2c5822-eb5e-428e-a3bd-3c1dfde04afb	c423a1f7-0205-4a7d-948e-459578c0b125	item.create	2026-09-30 06:56:04.591103+02
ec25d0a7-2dd2-417d-9a2c-1b7b3909ae0c	c423a1f7-0205-4a7d-948e-459578c0b125	item.edit	2026-09-30 06:56:04.591103+02
ac657cf0-297a-4a85-819b-134bfe718225	c423a1f7-0205-4a7d-948e-459578c0b125	item.delete	2026-09-30 06:56:04.591103+02
435e6b39-d09a-4aef-961e-044c56aafd75	c423a1f7-0205-4a7d-948e-459578c0b125	item.approve	2026-09-30 06:56:04.591103+02
a70bd1b8-58d1-4afa-86bb-64afbd365a5b	c423a1f7-0205-4a7d-948e-459578c0b125	item.print	2026-09-30 06:56:04.591103+02
18dfde84-35f7-48da-b3c7-3c88a14dd08b	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.read	2026-09-30 06:56:04.591103+02
592b8a4c-10e0-438a-bf15-721b694dc508	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.create	2026-09-30 06:56:04.591103+02
e58dd62a-48fb-49b3-98c2-3cc7a36a05e3	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.edit	2026-09-30 06:56:04.591103+02
b137f4d4-6d40-4d7d-9354-a235fd78754a	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.delete	2026-09-30 06:56:04.591103+02
e4e7f85d-4ea2-41d3-a292-3ff8c3db6ddd	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.approve	2026-09-30 06:56:04.591103+02
628f3d34-33bc-47eb-94ad-6d54a8a5bd8f	c423a1f7-0205-4a7d-948e-459578c0b125	gunnybag.print	2026-09-30 06:56:04.591103+02
dbc49cef-05a5-400b-8f30-b41d643cadd6	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.read	2026-09-30 06:56:04.591103+02
ec6e0da3-4c4e-4cd1-bc97-e7b3a592fa84	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.create	2026-09-30 06:56:04.591103+02
4dea431f-76e7-4f85-928a-570fd4b4cf7d	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.edit	2026-09-30 06:56:04.591103+02
42b036eb-dbb9-45e9-974a-c84dcbfe0eda	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.delete	2026-09-30 06:56:04.591103+02
c334641d-bdf8-4994-9aaf-d0ce32a79163	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.approve	2026-09-30 06:56:04.591103+02
d74e5f33-59a6-4afb-aff2-02ab52892649	c423a1f7-0205-4a7d-948e-459578c0b125	supplier.print	2026-09-30 06:56:04.591103+02
9746f3f6-d4a2-4b22-acc6-9a6e0d9f5d65	c423a1f7-0205-4a7d-948e-459578c0b125	customer.read	2026-09-30 06:56:04.591103+02
3d6de455-0ec5-4605-a141-97e1a6146a9f	c423a1f7-0205-4a7d-948e-459578c0b125	customer.create	2026-09-30 06:56:04.591103+02
c711a941-32d8-47ea-9837-1845c80509aa	c423a1f7-0205-4a7d-948e-459578c0b125	customer.edit	2026-09-30 06:56:04.591103+02
1c066d19-e561-4298-b95d-8aaa48891ab2	c423a1f7-0205-4a7d-948e-459578c0b125	customer.delete	2026-09-30 06:56:04.591103+02
e2805598-63c8-4beb-bd35-04b31a3ef8df	c423a1f7-0205-4a7d-948e-459578c0b125	customer.approve	2026-09-30 06:56:04.591103+02
8f5183b3-eb3d-40c9-8d8b-33ab4d4ad7ed	c423a1f7-0205-4a7d-948e-459578c0b125	customer.print	2026-09-30 06:56:04.591103+02
14612777-9125-4880-a38e-bc382e08a36c	c423a1f7-0205-4a7d-948e-459578c0b125	labour.read	2026-09-30 06:56:04.591103+02
fbe4b32c-cd4e-46fe-ab58-73c6a0875a95	c423a1f7-0205-4a7d-948e-459578c0b125	labour.create	2026-09-30 06:56:04.591103+02
ce87cb43-553e-4f59-964e-7d52c4af4e08	c423a1f7-0205-4a7d-948e-459578c0b125	labour.edit	2026-09-30 06:56:04.591103+02
ef8b6fbe-a191-46bc-ab4c-e597751018bf	c423a1f7-0205-4a7d-948e-459578c0b125	labour.delete	2026-09-30 06:56:04.591103+02
db050e40-1bb3-414e-80a3-bceb0028c81a	c423a1f7-0205-4a7d-948e-459578c0b125	labour.approve	2026-09-30 06:56:04.591103+02
15cd93a9-662f-468f-bd19-93a9e97d43a9	c423a1f7-0205-4a7d-948e-459578c0b125	labour.print	2026-09-30 06:56:04.591103+02
8d52fe23-ac58-493f-8b86-d79e207a7a40	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.read	2026-09-30 06:56:04.591103+02
a0e1ea77-81a2-4be2-bda1-62b645d743bf	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.create	2026-09-30 06:56:04.591103+02
2e57384e-c5fd-4954-a4d9-df578f9cb7ad	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.edit	2026-09-30 06:56:04.591103+02
5d2aa7fb-5c84-495c-8428-b268d842c0c2	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.delete	2026-09-30 06:56:04.591103+02
9f11373d-905b-4bbe-8ab4-2d74bef97eca	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.approve	2026-09-30 06:56:04.591103+02
3e0de33b-ff26-4eed-9102-39aba97e5443	c423a1f7-0205-4a7d-948e-459578c0b125	bagpurchase.print	2026-09-30 06:56:04.591103+02
07324d64-8264-4987-857e-7968a24da174	c423a1f7-0205-4a7d-948e-459578c0b125	roles.read	2026-09-30 06:56:04.591103+02
3e4355c9-0503-4ba0-80a2-392a22cceccf	c423a1f7-0205-4a7d-948e-459578c0b125	roles.create	2026-09-30 06:56:04.591103+02
5505d315-17c5-457d-8e2c-148d2d4e4002	c423a1f7-0205-4a7d-948e-459578c0b125	roles.edit	2026-09-30 06:56:04.591103+02
e5445f44-86c5-4cc1-9009-40b1f93fe2ce	c423a1f7-0205-4a7d-948e-459578c0b125	roles.delete	2026-09-30 06:56:04.591103+02
43bc816c-b0b2-405a-a2ba-36a84f519be7	c423a1f7-0205-4a7d-948e-459578c0b125	roles.approve	2026-09-30 06:56:04.591103+02
6502a0c1-de1c-4b07-8990-38ef1a9b1b8a	c423a1f7-0205-4a7d-948e-459578c0b125	roles.print	2026-09-30 06:56:04.591103+02
0357de27-5e84-4a63-b2f4-b291e8fb9bc1	c423a1f7-0205-4a7d-948e-459578c0b125	users.read	2026-09-30 06:56:04.591103+02
9c455c49-c476-455a-afba-83063f84351b	c423a1f7-0205-4a7d-948e-459578c0b125	users.create	2026-09-30 06:56:04.591103+02
98483aee-d440-477e-b7cd-2d88816e383b	c423a1f7-0205-4a7d-948e-459578c0b125	users.edit	2026-09-30 06:56:04.591103+02
475fd17d-9490-475d-b8dd-4a915ca35a5c	c423a1f7-0205-4a7d-948e-459578c0b125	users.delete	2026-09-30 06:56:04.591103+02
0731437c-c1f5-43bc-8030-5b5610dc9ad2	c423a1f7-0205-4a7d-948e-459578c0b125	users.approve	2026-09-30 06:56:04.591103+02
140ab4a0-dc71-406d-a6f7-b13fb20578a1	c423a1f7-0205-4a7d-948e-459578c0b125	users.print	2026-09-30 06:56:04.591103+02
64e63800-c913-4b2f-8c29-0ba4846d528a	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.read	2026-09-30 06:56:04.591103+02
fe014f3d-bdba-4061-80d5-0ee203a87248	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.create	2026-09-30 06:56:04.591103+02
0615331b-54b1-403c-9044-ba8eb40e873d	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.edit	2026-09-30 06:56:04.591103+02
cbe5e22e-ae67-43ee-a26d-e0827db40277	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.delete	2026-09-30 06:56:04.591103+02
b89aee28-b84a-4693-93a6-9e37857f7b7a	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.approve	2026-09-30 06:56:04.591103+02
baff27fc-4768-4bb4-b740-319bdbdb9255	c423a1f7-0205-4a7d-948e-459578c0b125	user-permission.print	2026-09-30 06:56:04.591103+02
1f20b5af-75f4-4625-94e3-52998f5eef5b	c423a1f7-0205-4a7d-948e-459578c0b125	branches.read	2026-09-30 06:56:04.591103+02
d228f15b-134e-483d-a32d-58e4182c356a	c423a1f7-0205-4a7d-948e-459578c0b125	branches.create	2026-09-30 06:56:04.591103+02
93910012-2cd4-4ece-b5a2-791643273156	c423a1f7-0205-4a7d-948e-459578c0b125	branches.edit	2026-09-30 06:56:04.591103+02
5f802f9e-51b8-4de5-9e45-040255a259a1	c423a1f7-0205-4a7d-948e-459578c0b125	branches.delete	2026-09-30 06:56:04.591103+02
743e858c-5d01-4144-bb86-f68683dbb38a	c423a1f7-0205-4a7d-948e-459578c0b125	branches.approve	2026-09-30 06:56:04.591103+02
7c8821ff-6eab-43df-b760-5c3144a914a3	c423a1f7-0205-4a7d-948e-459578c0b125	branches.print	2026-09-30 06:56:04.591103+02
f3837288-0cc3-459b-a421-7e411380b1eb	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.read	2026-09-30 06:56:04.591103+02
22d0820a-2bbd-4980-abe6-88bc6f7ea9df	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.create	2026-09-30 06:56:04.591103+02
953b8937-3a0e-4c03-894f-17da1a519343	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.edit	2026-09-30 06:56:04.591103+02
f9193495-a4a9-49c3-81ff-f9299cacab3c	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.delete	2026-09-30 06:56:04.591103+02
8b40cfc7-3474-45e6-a44d-17349640293e	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.approve	2026-09-30 06:56:04.591103+02
f95015bd-0ba2-43ab-bd6b-663cb52955d2	c423a1f7-0205-4a7d-948e-459578c0b125	branch-master.print	2026-09-30 06:56:04.591103+02
fc220ae3-e4d1-42d9-acee-ef2c914ec36b	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.read	2026-09-30 06:56:04.591103+02
dc0fa552-399f-431b-9b34-f59b06c7f481	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.create	2026-09-30 06:56:04.591103+02
ab923df8-4c47-4514-b0fc-a1a23117d2b6	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.edit	2026-09-30 06:56:04.591103+02
53204d0b-1f78-49a6-8f0d-1a03700c5ee4	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.delete	2026-09-30 06:56:04.591103+02
4544911c-a558-46b6-9bfb-30a6978d001a	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.approve	2026-09-30 06:56:04.591103+02
a72365bd-2d25-4148-af1e-732debfc2da5	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-order.print	2026-09-30 06:56:04.591103+02
c32490f6-0770-44af-95a1-ffe0578858fa	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.read	2026-09-30 06:56:04.591103+02
7bdfb11f-2be4-44ad-ab06-b2d120d82ca2	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.create	2026-09-30 06:56:04.591103+02
ff2476ce-7eec-401a-a552-735db69a9fb0	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.edit	2026-09-30 06:56:04.591103+02
9d875f22-544f-4e56-9c42-4a57656b3f8b	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.delete	2026-09-30 06:56:04.591103+02
de128368-9d35-449d-b46f-29956ed98fd1	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.approve	2026-09-30 06:56:04.591103+02
a00b0cd7-a087-4038-96bd-5426988c6761	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-invoice.print	2026-09-30 06:56:04.591103+02
8459ab2a-12e4-4b9d-a96d-2904faa8ef77	c423a1f7-0205-4a7d-948e-459578c0b125	sales.read	2026-09-30 06:56:04.591103+02
f562fc6c-6360-491c-9783-6eab2ee7039a	c423a1f7-0205-4a7d-948e-459578c0b125	sales.create	2026-09-30 06:56:04.591103+02
b39cd12c-4f25-4df8-b4b9-106bf8061b3f	c423a1f7-0205-4a7d-948e-459578c0b125	sales.edit	2026-09-30 06:56:04.591103+02
767163af-60d1-4360-9d1b-367d65c070e3	c423a1f7-0205-4a7d-948e-459578c0b125	sales.delete	2026-09-30 06:56:04.591103+02
491b9ffa-6d62-4c17-bd35-17b0b49a897c	c423a1f7-0205-4a7d-948e-459578c0b125	sales.approve	2026-09-30 06:56:04.591103+02
dc0c3414-c6a0-4f9f-891e-4ea05c322631	c423a1f7-0205-4a7d-948e-459578c0b125	sales.print	2026-09-30 06:56:04.591103+02
7958ca1a-9455-492e-93f8-7522638ddcd1	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.read	2026-09-30 06:56:04.591103+02
ae154116-bd38-4020-8d3e-cc2b24733c33	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.create	2026-09-30 06:56:04.591103+02
7febb284-bc9d-4e88-8482-16734d9a6d4b	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.edit	2026-09-30 06:56:04.591103+02
dd1a63b7-a047-43de-a901-d09c36eb4b3b	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.delete	2026-09-30 06:56:04.591103+02
58a1e271-7dc4-4dfc-bd92-0479150e0858	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.approve	2026-09-30 06:56:04.591103+02
8e01dddf-f200-4ddf-8963-44c73ef52320	c423a1f7-0205-4a7d-948e-459578c0b125	loading-dispatch.print	2026-09-30 06:56:04.591103+02
3d86cbf8-8f01-4af9-a064-a00aff83de58	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.read	2026-09-30 06:56:04.591103+02
7a442816-6d04-498a-a3e1-079b5f7e18f6	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.create	2026-09-30 06:56:04.591103+02
a819a57f-e8e9-4627-a591-22d8cece52d4	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.edit	2026-09-30 06:56:04.591103+02
8d875e8e-1530-4236-9d37-e2ce35366736	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.delete	2026-09-30 06:56:04.591103+02
4f8433f0-6039-4282-bd9d-91add52f1b3e	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.approve	2026-09-30 06:56:04.591103+02
2c0d3fe2-0412-49b8-8d77-8bd06762a6c7	c423a1f7-0205-4a7d-948e-459578c0b125	customer-receipt.print	2026-09-30 06:56:04.591103+02
2f2f94e4-74dd-4cbd-8111-5391f868ea13	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.read	2026-09-30 06:56:04.591103+02
e0df8e92-cf04-402c-941e-663c29313c60	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.create	2026-09-30 06:56:04.591103+02
af644086-bb1d-4ba8-8ea9-778d42b392a1	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.edit	2026-09-30 06:56:04.591103+02
84fcbfb1-4309-4c78-9c18-4f657e2024fe	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.delete	2026-09-30 06:56:04.591103+02
b947c203-dcdc-4999-91be-00caa3332bc8	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.approve	2026-09-30 06:56:04.591103+02
5ac19205-ddc8-4d1e-8b50-74556cf73d29	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-payment.print	2026-09-30 06:56:04.591103+02
f5c1706b-2164-4bf7-bd8d-c337e56c26a2	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.read	2026-09-30 06:56:04.591103+02
439e2efb-99f1-452c-ba57-d376c3e494b9	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.create	2026-09-30 06:56:04.591103+02
f1b39734-18a8-467e-88fd-40a49d39efb5	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.edit	2026-09-30 06:56:04.591103+02
62c4448e-ca28-43a5-8a68-cc781bef96e1	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.delete	2026-09-30 06:56:04.591103+02
f6f7307f-f945-4251-b1eb-b09152497075	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.approve	2026-09-30 06:56:04.591103+02
d938a36a-38ce-4d80-84b3-d10e5063ce22	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance.print	2026-09-30 06:56:04.591103+02
70401408-c90f-4d59-84b7-c68adec6cd2a	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.read	2026-09-30 06:56:04.591103+02
f06b25c9-9e7a-468a-8083-9f5c19e1226a	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.create	2026-09-30 06:56:04.591103+02
9f0e6c82-8834-4dbe-9911-7e80cbefa3ac	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.edit	2026-09-30 06:56:04.591103+02
3643387b-7579-4045-99fb-b6e7b02b4a96	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.delete	2026-09-30 06:56:04.591103+02
4eb71f4d-f1f5-482f-84df-6bafe75b1735	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.approve	2026-09-30 06:56:04.591103+02
c4769791-c187-444e-b01f-cd3baca9dd69	c423a1f7-0205-4a7d-948e-459578c0b125	cash-bank-expense.print	2026-09-30 06:56:04.591103+02
b36bf35f-218b-42c8-9931-ed562f9801da	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.read	2026-09-30 06:56:04.591103+02
df4c52f0-3a1f-4d44-9825-0d217894e3e1	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.create	2026-09-30 06:56:04.591103+02
c2823eba-07fe-4833-8c54-eb64c3b18a75	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.edit	2026-09-30 06:56:04.591103+02
bb22ffb2-7ea4-4658-8b30-614a381d9554	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.delete	2026-09-30 06:56:04.591103+02
c8add8a8-d68f-4547-a7af-cf5e6da66d12	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.approve	2026-09-30 06:56:04.591103+02
d2de3a68-988a-4ea3-a55d-81cf987fb041	c423a1f7-0205-4a7d-948e-459578c0b125	purchase-register.print	2026-09-30 06:56:04.591103+02
1d84d171-7c44-4dff-a3c5-c6a7c2674d27	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.read	2026-09-30 06:56:04.591103+02
5fd806d2-086f-4bd9-bd3e-407599a3a43c	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.create	2026-09-30 06:56:04.591103+02
6a85bd6f-d1d2-4bbd-9fb2-2e8599ea0d44	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.edit	2026-09-30 06:56:04.591103+02
f1262700-4417-47ec-ab7c-d38fa960c25a	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.delete	2026-09-30 06:56:04.591103+02
859f6bca-c9d8-4756-b51e-f2e6ebfcdcd9	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.approve	2026-09-30 06:56:04.591103+02
a985591a-d913-449d-a7d8-d5703d4f904d	c423a1f7-0205-4a7d-948e-459578c0b125	sales-register.print	2026-09-30 06:56:04.591103+02
38dd101d-7229-48f8-927c-637160465d4c	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.read	2026-09-30 06:56:04.591103+02
b453c2fe-2553-4a4b-b44f-df78fabb9de4	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.create	2026-09-30 06:56:04.591103+02
4c77ed25-a10e-4c02-887d-cf6bc20f315f	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.edit	2026-09-30 06:56:04.591103+02
ddfe847f-b3f0-4d7b-b124-f06f3e4be3b4	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.delete	2026-09-30 06:56:04.591103+02
8c558e0b-8630-4ef5-9465-5ea1da08e0bf	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.approve	2026-09-30 06:56:04.591103+02
71d1b2c1-d0df-4bb3-8c74-543310e25765	c423a1f7-0205-4a7d-948e-459578c0b125	supplier-statement.print	2026-09-30 06:56:04.591103+02
4d927902-0b14-4bb2-9bef-d8aafd25576c	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.read	2026-09-30 06:56:04.591103+02
7462365c-a9dc-4b8f-b1c8-bd2cf963d3ad	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.create	2026-09-30 06:56:04.591103+02
639f2308-de3e-4500-8dee-fbf5611db4f2	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.edit	2026-09-30 06:56:04.591103+02
86c86694-1a7d-4822-b79f-5f009e0a1514	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.delete	2026-09-30 06:56:04.591103+02
00415f5e-ce22-4e43-bd69-55b5ef4fd5f3	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.approve	2026-09-30 06:56:04.591103+02
f7782d8b-4e2b-4c70-990b-14cc862c4888	c423a1f7-0205-4a7d-948e-459578c0b125	customer-statement.print	2026-09-30 06:56:04.591103+02
654c14de-d36f-4c1c-9f89-f7597c780fb0	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.read	2026-09-30 06:56:04.591103+02
0f6bc3fe-7ae5-4f3a-a22c-884801c9ffa8	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.create	2026-09-30 06:56:04.591103+02
0bf48b65-dbb7-4fed-807f-dda6274d4612	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.edit	2026-09-30 06:56:04.591103+02
829a8150-3cd3-45a1-8d90-aeb7ab7f9c00	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.delete	2026-09-30 06:56:04.591103+02
dfc9d45d-75d9-4c95-b3a0-60348de118bd	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.approve	2026-09-30 06:56:04.591103+02
40485106-62f7-4ba1-b5f6-7027eee5aac5	c423a1f7-0205-4a7d-948e-459578c0b125	labour-attendance-report.print	2026-09-30 06:56:04.591103+02
78dcee7b-3386-4487-a1b3-51d01c8e9ffe	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.read	2026-09-30 06:56:04.591103+02
fa837de3-5062-4718-9ac0-a15cc393d45b	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.create	2026-09-30 06:56:04.591103+02
c457c977-53b2-4ce8-8124-9a8dc2ec627e	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.edit	2026-09-30 06:56:04.591103+02
6a23eebb-ead2-4025-a678-ab6e77badf4b	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.delete	2026-09-30 06:56:04.591103+02
795a7c1c-e0bc-4d45-860e-ef48635d267c	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.approve	2026-09-30 06:56:04.591103+02
f97cb5bc-64a6-478f-b2e0-52971894d61d	c423a1f7-0205-4a7d-948e-459578c0b125	pending-dispatch.print	2026-09-30 06:56:04.591103+02
144557ff-50fe-44db-9e45-3ad2977f388c	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.read	2026-09-30 06:56:04.591103+02
bba7ac30-fdbe-40b4-b84c-c91da76b3662	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.create	2026-09-30 06:56:04.591103+02
b7aeaf1a-9aae-4d0c-9899-3471dfcd8f3a	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.edit	2026-09-30 06:56:04.591103+02
19483868-c96c-4eac-b8cb-6e71b2adefab	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.delete	2026-09-30 06:56:04.591103+02
1d2f36ae-2573-4788-8a3f-3884c8f9edb4	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.approve	2026-09-30 06:56:04.591103+02
8f40df9f-715a-4443-8066-ce883a7cba47	c423a1f7-0205-4a7d-948e-459578c0b125	profit-loss.print	2026-09-30 06:56:04.591103+02
16ca96c4-5019-467b-bfc4-f447a8c745ba	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.read	2026-09-30 06:56:04.591103+02
14495186-53c4-4592-852e-27db9c0eab3b	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.create	2026-09-30 06:56:04.591103+02
908893d4-e3b2-4930-8952-3a7184db8973	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.edit	2026-09-30 06:56:04.591103+02
34060489-3ee7-4e7e-8432-80fd0169bb6f	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.delete	2026-09-30 06:56:04.591103+02
7c57b376-213e-4788-94c3-b5fc76237326	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.approve	2026-09-30 06:56:04.591103+02
5d2a8e69-52b5-469f-9e3f-648656ae867f	c423a1f7-0205-4a7d-948e-459578c0b125	outstanding.print	2026-09-30 06:56:04.591103+02
62c31fb3-4717-47ef-a426-4300b7f6e4e7	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.read	2026-09-30 11:03:02.608629+02
19cdc421-e15c-4540-81d5-822a6ead4d14	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.create	2026-09-30 11:03:02.608629+02
2e5f423c-18ef-4423-bef9-dc530dc1f873	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.edit	2026-09-30 11:03:02.608629+02
bbe1a219-6ca6-4d40-8c41-294e0f69f6c8	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.delete	2026-09-30 11:03:02.608629+02
bf9f5603-1879-40ab-b274-52e87c6032ed	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.approve	2026-09-30 11:03:02.608629+02
6c2c13dc-9536-4f59-99da-444f359780fe	892811fc-edb8-4ebb-9cdc-97db00024b08	dashboard.print	2026-09-30 11:03:02.608629+02
6362fed9-a726-4369-bf33-1728c4b4ae72	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.read	2026-09-30 11:03:02.608629+02
a5dd5bc7-8721-4e1f-b0e8-9cc4bb34e296	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.create	2026-09-30 11:03:02.608629+02
7fc5ab9d-b3b4-4a3b-a28b-21cba0d5f7f3	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.edit	2026-09-30 11:03:02.608629+02
bbb05a2f-be71-4e78-9ee5-46d53136478d	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.delete	2026-09-30 11:03:02.608629+02
b08d40dd-1457-472c-b38a-2d9cdd3f7c04	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.approve	2026-09-30 11:03:02.608629+02
95574f80-c763-49e4-9760-91011e0c0452	892811fc-edb8-4ebb-9cdc-97db00024b08	organization.print	2026-09-30 11:03:02.608629+02
9bba5f76-9fb3-4445-bc75-20ba3628a980	892811fc-edb8-4ebb-9cdc-97db00024b08	item.read	2026-09-30 11:03:02.608629+02
f53c9f1e-a5a3-4e84-baa7-c4bb24db9d74	892811fc-edb8-4ebb-9cdc-97db00024b08	item.create	2026-09-30 11:03:02.608629+02
57bddcc2-6a5d-4c9d-8624-c2b0eff16869	892811fc-edb8-4ebb-9cdc-97db00024b08	item.edit	2026-09-30 11:03:02.608629+02
2ae58f65-4082-43bd-9f4b-1ecbf375c2b6	892811fc-edb8-4ebb-9cdc-97db00024b08	item.delete	2026-09-30 11:03:02.608629+02
846b7a1e-18c9-4618-ace4-89dc47578dc0	892811fc-edb8-4ebb-9cdc-97db00024b08	item.approve	2026-09-30 11:03:02.608629+02
687413f1-0cb9-4b71-bcec-a4a236288c0b	892811fc-edb8-4ebb-9cdc-97db00024b08	item.print	2026-09-30 11:03:02.608629+02
b9c6f634-a9fe-4cdb-b3dd-65e9993e1846	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.read	2026-09-30 11:03:02.608629+02
e289f62e-586f-4107-82c5-ae47635f80d8	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.create	2026-09-30 11:03:02.608629+02
eea299ec-e485-4c52-a64c-48b3a4f2af8e	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.edit	2026-09-30 11:03:02.608629+02
791d1c09-a674-440f-b4c1-a439462dfe97	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.delete	2026-09-30 11:03:02.608629+02
2e9c3246-50f0-4118-95f4-b2c5f062f01a	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.approve	2026-09-30 11:03:02.608629+02
5b4c0dfe-c9a3-4231-9e8b-f61116fe8d5a	892811fc-edb8-4ebb-9cdc-97db00024b08	gunnybag.print	2026-09-30 11:03:02.608629+02
2f449447-ad58-4a16-95a9-e3ab3899b4f4	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.read	2026-09-30 11:03:02.608629+02
c2ac324b-dd76-4f3d-85df-628d0c6d4341	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.create	2026-09-30 11:03:02.608629+02
876830e5-89e9-4e51-a3e2-2e67a69992e5	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.edit	2026-09-30 11:03:02.608629+02
13eb93db-bc23-49af-8375-d58fa872958a	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.delete	2026-09-30 11:03:02.608629+02
8635391e-47a2-4ba5-8123-66bd47eadbed	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.approve	2026-09-30 11:03:02.608629+02
6b52f87f-cdd0-4471-aaa0-e74175366ba0	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier.print	2026-09-30 11:03:02.608629+02
6ca2afc7-a0ef-46c7-872b-7601414bff89	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.read	2026-09-30 11:03:02.608629+02
3a099a7b-1879-49ad-bf39-a74da10daf0e	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.create	2026-09-30 11:03:02.608629+02
7193488f-eff3-4b7a-ab7a-6b6fc8c6100a	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.edit	2026-09-30 11:03:02.608629+02
096d480e-76b2-46ea-b940-439210630319	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.delete	2026-09-30 11:03:02.608629+02
97c78911-c1e3-4c13-90dd-8bfc973d30d0	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.approve	2026-09-30 11:03:02.608629+02
1ae7d400-e8de-4939-9ab6-76c71f90d270	892811fc-edb8-4ebb-9cdc-97db00024b08	customer.print	2026-09-30 11:03:02.608629+02
b6cc01ac-e5bf-4d82-9198-08ce37ff715d	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.read	2026-09-30 11:03:02.608629+02
6ab6d97c-0029-4ae4-ad45-f81cee6cfa48	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.create	2026-09-30 11:03:02.608629+02
bf692465-c583-4dc5-90cd-b03fb657f000	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.edit	2026-09-30 11:03:02.608629+02
55bd4835-beb4-45eb-bdeb-35a7376364bc	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.delete	2026-09-30 11:03:02.608629+02
ea2b01b3-4d6f-444e-b42a-92e06be77427	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.approve	2026-09-30 11:03:02.608629+02
cb409bfd-41e9-414a-9ce7-b70675db4170	892811fc-edb8-4ebb-9cdc-97db00024b08	labour.print	2026-09-30 11:03:02.608629+02
38211b2f-f1e1-4ef8-9623-f81baa378f50	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.read	2026-09-30 11:03:02.608629+02
91a2e55d-2a2d-4ad8-bbf3-5c4eb098381e	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.create	2026-09-30 11:03:02.608629+02
d90e21c3-0352-4ef3-b0b6-1c5f2d36cc77	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.edit	2026-09-30 11:03:02.608629+02
d6f1bfd1-4435-4aa0-a8b8-4b7256b0b0d7	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.delete	2026-09-30 11:03:02.608629+02
7989503e-c9e9-45af-8704-7fe2acd00a20	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.approve	2026-09-30 11:03:02.608629+02
e424b93b-342a-42e0-b2a0-b1233ae536be	892811fc-edb8-4ebb-9cdc-97db00024b08	bagpurchase.print	2026-09-30 11:03:02.608629+02
9456bc9a-dd9c-4702-88a0-5dad520de426	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.read	2026-09-30 11:03:02.608629+02
09a911df-e488-4bb6-8a1a-195cd35bc9c6	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.create	2026-09-30 11:03:02.608629+02
15dae5f7-1ba1-4677-a29b-32c5bd18fe04	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.edit	2026-09-30 11:03:02.608629+02
83f391aa-d45a-40b7-a185-5b3ef14a4d9e	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.delete	2026-09-30 11:03:02.608629+02
6046b82a-5243-445e-ae8f-a6d33d0f89ce	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.approve	2026-09-30 11:03:02.608629+02
fb070e81-c49f-4bdd-b103-18d7bd394013	892811fc-edb8-4ebb-9cdc-97db00024b08	roles.print	2026-09-30 11:03:02.608629+02
4071bf4a-c8c8-41cf-a3a8-5cb50e9dbf78	892811fc-edb8-4ebb-9cdc-97db00024b08	users.read	2026-09-30 11:03:02.608629+02
1dedcab7-5ccd-4140-80b4-cd81c9897fc0	892811fc-edb8-4ebb-9cdc-97db00024b08	users.create	2026-09-30 11:03:02.608629+02
64f6ff5c-f151-4a4b-a311-27f8e7841c9f	892811fc-edb8-4ebb-9cdc-97db00024b08	users.edit	2026-09-30 11:03:02.608629+02
b890dad5-1b14-46f6-bf7d-aecb83820e95	892811fc-edb8-4ebb-9cdc-97db00024b08	users.delete	2026-09-30 11:03:02.608629+02
a3cf69ee-038e-48f4-a3b9-5e3952e23696	892811fc-edb8-4ebb-9cdc-97db00024b08	users.approve	2026-09-30 11:03:02.608629+02
b9e907bd-c935-4dd9-a582-fac35dcdb6d0	892811fc-edb8-4ebb-9cdc-97db00024b08	users.print	2026-09-30 11:03:02.608629+02
16a144fe-891a-4cb2-96d7-5a15a5ac0ec2	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.read	2026-09-30 11:03:02.608629+02
89c0fcdb-d1c9-4161-8153-cf66c6aadf2e	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.create	2026-09-30 11:03:02.608629+02
714ee95b-b2c4-4b6d-af42-ec1f7fff198a	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.edit	2026-09-30 11:03:02.608629+02
dd8d726a-6355-4674-9221-ede876284d70	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.delete	2026-09-30 11:03:02.608629+02
46b8f4c7-381b-4386-9f76-6225334e9ced	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.approve	2026-09-30 11:03:02.608629+02
e51049a7-735c-418c-be3f-7ffd994c9dbd	892811fc-edb8-4ebb-9cdc-97db00024b08	user-permission.print	2026-09-30 11:03:02.608629+02
82f9e02d-6c95-42f6-b479-9f5922253225	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.read	2026-09-30 11:03:02.608629+02
01b46fb8-bbc2-4760-81e6-69c03e1187cb	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.create	2026-09-30 11:03:02.608629+02
d79a659c-fcad-481b-9217-d860e0c28811	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.edit	2026-09-30 11:03:02.608629+02
74aea487-cfd5-4f89-88b6-657127967367	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.delete	2026-09-30 11:03:02.608629+02
89d24496-4491-42d4-ab8a-92b931ff6abf	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.approve	2026-09-30 11:03:02.608629+02
6c00f8d5-ea09-44d1-ab9b-132498e5ced9	892811fc-edb8-4ebb-9cdc-97db00024b08	branches.print	2026-09-30 11:03:02.608629+02
b1dd5e41-7ef8-4225-918c-7473fdb880d5	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.read	2026-09-30 11:03:02.608629+02
aebebfe0-eec2-4ab1-a243-3e42f1e56e5e	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.create	2026-09-30 11:03:02.608629+02
0b5c7593-ddce-4ba8-b831-ddd976017a7e	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.edit	2026-09-30 11:03:02.608629+02
f558845a-ba98-4c17-a125-c5bcfb5e464c	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.delete	2026-09-30 11:03:02.608629+02
0e833690-8904-4e5b-b143-b95f5cd099e1	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.approve	2026-09-30 11:03:02.608629+02
dc566513-9a97-43ea-94c4-6f286c0b9199	892811fc-edb8-4ebb-9cdc-97db00024b08	branch-master.print	2026-09-30 11:03:02.608629+02
e21007c2-b06e-4cf0-9ba4-b5ccb5bbe3d6	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.read	2026-09-30 11:03:02.608629+02
12a6cc73-77c6-4cf7-bdf2-6450a930d03d	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.create	2026-09-30 11:03:02.608629+02
70fa00e7-4ac8-4481-812b-15f478fabb2c	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.edit	2026-09-30 11:03:02.608629+02
89a14f50-9ee4-4870-b356-86664504b4cf	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.delete	2026-09-30 11:03:02.608629+02
54a00ddc-dea3-473f-a00d-a1f08632fb7a	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.approve	2026-09-30 11:03:02.608629+02
af2980c0-c57e-4c10-99c2-651369806590	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-order.print	2026-09-30 11:03:02.608629+02
1a264aed-a448-46f8-93cd-d8eb23067050	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.read	2026-09-30 11:03:02.608629+02
6bacdc37-ad23-436d-97c5-6f27897f5b14	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.create	2026-09-30 11:03:02.608629+02
1a09c1e9-cfa5-46ea-be9b-da7eebea25cb	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.edit	2026-09-30 11:03:02.608629+02
4bd50f83-2275-47c8-a56e-4f262bcb2cda	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.delete	2026-09-30 11:03:02.608629+02
4e155ec3-dae9-4aa1-a8e3-512d2bf61967	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.approve	2026-09-30 11:03:02.608629+02
454639b3-0e43-4bd7-bda8-7a0b07055c81	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-invoice.print	2026-09-30 11:03:02.608629+02
47fb3cbd-7a58-4015-b226-7c64b2cb7576	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.read	2026-09-30 11:03:02.608629+02
685b027c-d22c-4368-8c15-edb3c9d5797b	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.create	2026-09-30 11:03:02.608629+02
2be39640-3e26-4d32-8db4-e2b9e79e76d2	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.edit	2026-09-30 11:03:02.608629+02
daf50edd-05c7-4fd9-b1e8-735a70206835	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.delete	2026-09-30 11:03:02.608629+02
cec51889-ada6-4341-befa-f720c3d1a4cf	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.approve	2026-09-30 11:03:02.608629+02
65c2a3d6-d3e7-4033-a064-7adc32b8c6d2	892811fc-edb8-4ebb-9cdc-97db00024b08	sales.print	2026-09-30 11:03:02.608629+02
23e0eae0-1953-4c04-8409-c84032a19338	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.read	2026-09-30 11:03:02.608629+02
4df4e600-018f-45a6-9038-fe77e8534b00	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.create	2026-09-30 11:03:02.608629+02
4c557a22-4afe-4eb3-9265-df9306a18df7	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.edit	2026-09-30 11:03:02.608629+02
75d97634-b514-4b17-b9b0-98fbac6abc5a	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.delete	2026-09-30 11:03:02.608629+02
02d9dbfa-dd86-4ed4-ac00-6641b5db8b39	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.approve	2026-09-30 11:03:02.608629+02
cc4cc32f-bfe1-4eec-accb-0bd13595241a	892811fc-edb8-4ebb-9cdc-97db00024b08	loading-dispatch.print	2026-09-30 11:03:02.608629+02
8faf0590-469e-467f-99f5-0ef07be5470b	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.read	2026-09-30 11:03:02.608629+02
43e24e33-7f50-4658-ad1e-d6ce2eec3805	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.create	2026-09-30 11:03:02.608629+02
c18506c2-57b4-4bd3-b489-c789e0e1a697	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.edit	2026-09-30 11:03:02.608629+02
c2ba622a-54bf-40ac-91eb-3e531f3105b6	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.delete	2026-09-30 11:03:02.608629+02
00fb40dc-c80f-474a-9c20-445d8740e0d1	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.approve	2026-09-30 11:03:02.608629+02
4ed51045-42e0-42dc-afac-f34862cec5e8	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-receipt.print	2026-09-30 11:03:02.608629+02
af99b20b-72a0-416a-af24-6756dd4caf6c	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.read	2026-09-30 11:03:02.608629+02
c392b13c-d2ee-418a-902c-245853155ec6	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.create	2026-09-30 11:03:02.608629+02
9dc8b51b-dc97-456b-b339-171ea5e9093b	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.edit	2026-09-30 11:03:02.608629+02
a824fd6b-93e8-4290-822a-df4faf6faa2f	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.delete	2026-09-30 11:03:02.608629+02
14521eee-d979-40cb-a8a7-47c35453fbf8	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.approve	2026-09-30 11:03:02.608629+02
5111011c-a38b-4ae5-acca-0e7259dbbcf5	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-payment.print	2026-09-30 11:03:02.608629+02
aeec3fed-890e-4a6f-8caa-48b7bba202ea	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.read	2026-09-30 11:03:02.608629+02
c3e9e41c-caaf-4753-8726-5fb4138377de	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.create	2026-09-30 11:03:02.608629+02
bfd2923a-50bf-4ab8-9ae2-2e3d9b2caf9a	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.edit	2026-09-30 11:03:02.608629+02
455cc8d6-e3b7-4b75-808c-4f1da327e0fb	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.delete	2026-09-30 11:03:02.608629+02
eb7bf9fb-df79-468c-af65-8997fbf232fe	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.approve	2026-09-30 11:03:02.608629+02
c5a2e40d-3bb5-4c91-9b7e-f02037add5a8	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance.print	2026-09-30 11:03:02.608629+02
346a25d3-4efc-43ec-a706-b144643dc617	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.read	2026-09-30 11:03:02.608629+02
3b17604e-b8fe-4905-80f9-466f7cd124ee	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.create	2026-09-30 11:03:02.608629+02
ee0eb749-035d-4168-80a3-ed55a8ca8d54	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.edit	2026-09-30 11:03:02.608629+02
43cf3b40-c790-44f7-9914-5d3652465d7f	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.delete	2026-09-30 11:03:02.608629+02
d415b8f5-7141-49f6-949b-87087e293696	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.approve	2026-09-30 11:03:02.608629+02
91e97429-8ca5-4709-849b-c1b7db11a3e6	892811fc-edb8-4ebb-9cdc-97db00024b08	cash-bank-expense.print	2026-09-30 11:03:02.608629+02
e0133508-5fef-4af4-be00-f200fce70ca3	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.read	2026-09-30 11:03:02.608629+02
eb2ab083-a3b5-4430-a6e0-e7f3a5c683d4	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.create	2026-09-30 11:03:02.608629+02
cb741f52-8e0f-4c61-91fb-8ae738454b74	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.edit	2026-09-30 11:03:02.608629+02
44acf54b-99e6-49d6-8560-37677d717f77	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.delete	2026-09-30 11:03:02.608629+02
6c8b4808-cd9d-4aea-894f-3f67ab5a531d	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.approve	2026-09-30 11:03:02.608629+02
5f4743db-0b8d-40db-b630-9d92694ab50f	892811fc-edb8-4ebb-9cdc-97db00024b08	purchase-register.print	2026-09-30 11:03:02.608629+02
2cc89541-843c-4d54-b1f2-82c025b09455	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.read	2026-09-30 11:03:02.608629+02
a5416ef7-5029-4abb-b010-54cc8c0d96c2	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.create	2026-09-30 11:03:02.608629+02
923fddac-88a0-44eb-bdea-16353c37224c	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.edit	2026-09-30 11:03:02.608629+02
796794a3-ac0d-4a43-937b-902504ada6f4	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.delete	2026-09-30 11:03:02.608629+02
030976e2-f3b0-4226-86d4-8b5f76ac1de5	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.approve	2026-09-30 11:03:02.608629+02
8cf37b9f-9cda-4047-aa1d-189e962e303e	892811fc-edb8-4ebb-9cdc-97db00024b08	sales-register.print	2026-09-30 11:03:02.608629+02
d841bc4f-7b50-465f-bc3e-a5aa0205d449	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.read	2026-09-30 11:03:02.608629+02
a9bec13c-e15f-4bb6-9a5d-22fdb678c9bf	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.create	2026-09-30 11:03:02.608629+02
49dbe286-425e-42bc-8287-f06c2883a76a	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.edit	2026-09-30 11:03:02.608629+02
0a723399-d55a-4375-aa57-2e49591df45e	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.delete	2026-09-30 11:03:02.608629+02
bda3b76f-4a3b-41a0-b1ab-93153feb2d13	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.approve	2026-09-30 11:03:02.608629+02
f48ab588-a2e0-4b37-bb37-3f5a87908b89	892811fc-edb8-4ebb-9cdc-97db00024b08	supplier-statement.print	2026-09-30 11:03:02.608629+02
78c2b642-50f4-4e67-8ca8-fb42b71c3e29	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.read	2026-09-30 11:03:02.608629+02
59e79846-c9f0-4218-bdd5-c1e6847f5304	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.create	2026-09-30 11:03:02.608629+02
0f218633-e32b-432b-9b4b-d27a12f1b568	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.edit	2026-09-30 11:03:02.608629+02
63cce1ae-a84b-4290-8f4f-cb091a13282e	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.delete	2026-09-30 11:03:02.608629+02
83551005-913b-4a67-8270-b2c5dd0b94de	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.approve	2026-09-30 11:03:02.608629+02
6d4e3af7-9e4c-46c1-a97e-2c2c853f047a	892811fc-edb8-4ebb-9cdc-97db00024b08	customer-statement.print	2026-09-30 11:03:02.608629+02
c3b6ab34-7a93-4eca-b37c-ca4ce1b4ee71	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.read	2026-09-30 11:03:02.608629+02
c02fe0df-95af-4037-b66d-6aa5a15cf7d4	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.create	2026-09-30 11:03:02.608629+02
67c6c80c-f779-431f-99f3-a165f3a5f09f	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.edit	2026-09-30 11:03:02.608629+02
958a8368-70d6-4a34-9d8f-b9768c87e3fe	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.delete	2026-09-30 11:03:02.608629+02
fa5a9d16-58bf-41de-8c90-4d8789189577	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.approve	2026-09-30 11:03:02.608629+02
bc4bd613-3eb6-4db5-9a4f-88d888ab17e9	892811fc-edb8-4ebb-9cdc-97db00024b08	labour-attendance-report.print	2026-09-30 11:03:02.608629+02
140d1dc2-82e8-482f-904e-4a08352f36ff	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.read	2026-09-30 11:03:02.608629+02
076acb58-9636-42f4-8d3f-6c11666e5afa	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.create	2026-09-30 11:03:02.608629+02
d44b438d-0462-4431-afbd-57e005dfafa3	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.edit	2026-09-30 11:03:02.608629+02
6be8ba15-60a4-4cc8-8aab-21cf91729657	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.delete	2026-09-30 11:03:02.608629+02
130180a6-6611-4d17-bc67-409497d088cf	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.approve	2026-09-30 11:03:02.608629+02
ff86b4c7-9571-496b-9653-cf0f35e9ad32	892811fc-edb8-4ebb-9cdc-97db00024b08	pending-dispatch.print	2026-09-30 11:03:02.608629+02
0d1250b3-f14b-417a-96f8-b1c01d522444	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.read	2026-09-30 11:03:02.608629+02
0a17a9b8-795e-4c79-8424-240c14f737ac	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.create	2026-09-30 11:03:02.608629+02
f1533592-c54c-4761-8658-e2b1b8e01e6a	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.edit	2026-09-30 11:03:02.608629+02
acf9f487-3319-44fd-9e94-05bb63ef95cf	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.delete	2026-09-30 11:03:02.608629+02
1f755f79-416c-4c38-af12-1c81aa774f2e	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.approve	2026-09-30 11:03:02.608629+02
a6485672-5992-41ff-bc3c-1fd12ba99099	892811fc-edb8-4ebb-9cdc-97db00024b08	profit-loss.print	2026-09-30 11:03:02.608629+02
22b865ea-d538-4da8-9f7d-41bf8e638b9e	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.read	2026-09-30 11:03:02.608629+02
ea7f2813-81d1-4b27-9707-5fba6015c2e5	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.create	2026-09-30 11:03:02.608629+02
0f7b71e5-ad23-4499-9eb9-1d007600ed4c	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.edit	2026-09-30 11:03:02.608629+02
1a998ce4-1460-4773-af88-b17bbc02ca4c	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.delete	2026-09-30 11:03:02.608629+02
65101df2-4ebf-41ea-924c-42471f103ee8	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.approve	2026-09-30 11:03:02.608629+02
317c9467-d4dd-4e0a-b667-181be934fb5a	892811fc-edb8-4ebb-9cdc-97db00024b08	outstanding.print	2026-09-30 11:03:02.608629+02
\.


--
-- TOC entry 4176 (class 0 OID 83051)
-- Dependencies: 245
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.roles (id, organization_id, role_name, description, status, created_at, updated_at, is_system_role) FROM stdin;
25425399-fa56-4ad5-b01a-297b18c41c86	1a9ecdc8-26c2-43d0-afa5-be8391433134	OWNER	Organization owner with full access	ACTIVE	2026-08-28 12:30:34.008089+02	2026-08-28 12:30:34.008089+02	t
6d9d218f-3de8-40f4-8d0a-dcde32477d70	55ccf395-d46a-454e-9513-aae83101da2e	OWNER	Organization owner with full access	ACTIVE	2026-08-28 14:30:03.217179+02	2026-08-28 14:30:03.217179+02	t
a2516840-bc89-4ad1-be4d-28416038256b	55ccf395-d46a-454e-9513-aae83101da2e	Admin		ACTIVE	2026-08-28 14:34:56.303305+02	2026-08-28 14:34:56.303305+02	f
eea44eb5-5273-4be3-bc10-286d1d1c0d8a	55ccf395-d46a-454e-9513-aae83101da2e	Supervisor		ACTIVE	2026-08-28 14:35:23.452987+02	2026-08-28 14:35:23.452987+02	f
211aeb0d-7d02-46a6-a7ad-6dff3d4a0e12	711212e2-0af4-48a0-9dcc-c27908e0bc57	OWNER	Organization owner with full access	ACTIVE	2026-09-01 07:12:49.085266+02	2026-09-01 07:12:49.085266+02	t
ce0539d1-1c10-4bf5-9924-fcf0dca9245b	711212e2-0af4-48a0-9dcc-c27908e0bc57	Admin		ACTIVE	2026-09-01 07:17:50.919213+02	2026-09-01 07:17:50.919213+02	f
53c98901-d3fb-4c27-9ad9-5fa4e59add3c	711212e2-0af4-48a0-9dcc-c27908e0bc57	Employee		ACTIVE	2026-09-01 07:17:58.777754+02	2026-09-01 07:17:58.777754+02	f
e76f94cb-165e-41c4-b5c8-68ad71f0ef16	f98a9468-b922-4394-9a33-7eb6656df94a	OWNER	Organization owner with full access	ACTIVE	2026-09-01 08:11:37.901273+02	2026-09-01 08:11:37.901273+02	t
9bad869b-014b-455c-8df5-e562a17bd782	072469af-5276-48c7-90ea-1c6cb1402941	OWNER	Organization owner with full access	ACTIVE	2026-09-02 07:13:41.279481+02	2026-09-02 07:13:41.279481+02	t
0db77416-723d-4eb8-915c-1367c0cbe0d4	cc49535c-1a73-4b22-884e-85d50115552e	OWNER	Organization owner with full access	ACTIVE	2026-09-29 09:25:47.399403+02	2026-09-29 09:25:47.399403+02	t
10b3be4e-eb63-4a71-a85d-50466052ab88	cc49535c-1a73-4b22-884e-85d50115552e	Sales	Sale products	ACTIVE	2026-09-29 09:39:53.913499+02	2026-09-29 09:39:53.913499+02	f
9e00f416-6169-4ec5-8516-ed1b4a0992f8	cc49535c-1a73-4b22-884e-85d50115552e	labour	do the assigned work	ACTIVE	2026-09-29 09:40:52.570863+02	2026-09-29 09:58:53.052794+02	f
1729e8bd-8576-4d59-9067-ebab425d94df	6e9305b1-0883-4480-99b0-5ebd565ff42f	OWNER	Organization owner with full access	ACTIVE	2026-09-29 12:15:10.959745+02	2026-09-29 12:15:10.959745+02	t
bc050983-78cc-4bb0-ade9-8fedcb6a6aec	58f05570-8541-4a3f-9d87-98f121825be0	OWNER	Organization owner with full access	ACTIVE	2026-09-29 15:06:10.650094+02	2026-09-29 15:07:23.559918+02	t
075e39de-a79f-4351-b76d-1bafa5ad6e16	58f05570-8541-4a3f-9d87-98f121825be0	labour	do works as scheduled	ACTIVE	2026-09-29 15:09:04.888998+02	2026-09-29 15:09:04.888998+02	f
8a096dca-69fb-4d21-aed7-d653eea01b2d	58f05570-8541-4a3f-9d87-98f121825be0	Sales	Sale product	ACTIVE	2026-09-29 15:09:19.29202+02	2026-09-29 15:09:19.29202+02	f
39e47100-5e34-4648-a97f-adf09dd5b499	033626cd-b94f-447a-b3f3-8ef6d9873c9c	OWNER	Organization owner with full access	ACTIVE	2026-09-30 06:50:09.730008+02	2026-09-30 06:50:09.730008+02	t
c423a1f7-0205-4a7d-948e-459578c0b125	5cf68b94-c434-43ec-a87d-d55f42c85f10	OWNER	Organization owner with full access	ACTIVE	2026-09-30 06:56:04.591103+02	2026-09-30 06:56:04.591103+02	t
892811fc-edb8-4ebb-9cdc-97db00024b08	78f86887-9920-4c30-b103-b8b6202546fc	OWNER	Organization owner with full access	ACTIVE	2026-09-30 11:03:02.608629+02	2026-09-30 11:03:02.608629+02	t
e8e39530-54b4-42f9-b711-a61a642d284b	78f86887-9920-4c30-b103-b8b6202546fc	Sales	Sales Products	ACTIVE	2026-09-30 11:05:08.266828+02	2026-09-30 11:05:08.266828+02	f
a4343206-1c7d-4042-9d62-4a4766792a86	78f86887-9920-4c30-b103-b8b6202546fc	labour	work as scheduled	ACTIVE	2026-09-30 11:05:26.959931+02	2026-09-30 11:05:26.959931+02	f
\.


--
-- TOC entry 4177 (class 0 OID 83058)
-- Dependencies: 246
-- Data for Name: sales_order_items; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sales_order_items (id, sales_order_id, item_id, quantity, discount, actual_quantity, sale_cost, sale_amount, amount, created_at, pieces_percentage, pieces, base_cost) FROM stdin;
SOL-1787913434481-0	SO-1787913431922	IT-1787913209225	100	10	90	70	6300	6300	2026-08-28 12:37:14.478293+02	0	0	0
SOL-1787924921210-0	SO-1787924915443	IT-1787921198944	25000	30	24271.84466	54	1310679.61	1310679.61	2026-08-28 15:48:41.208283+02	0	0	0
SOL-1788262538020-0	SO-1788262533568	IT-1788241162742	100000	100	99900	35	3496500	3496500	2026-09-01 13:35:38.016407+02	0	0	0
SOL-1788498940201-0	SO-1788498937953	IT-1788241162742	3000	100	2900	45	130500	130500	2026-09-04 07:15:40.19945+02	0	0	0
SOL-1788957797238-0	SO-1788957773762	IT-1788241162742	2500	100	2400	130	312000	312000	2026-09-09 14:43:17.228221+02	0	0	0
\.


--
-- TOC entry 4178 (class 0 OID 83070)
-- Dependencies: 247
-- Data for Name: sales_orders; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.sales_orders (id, so_number, organization_id, customer_id, so_date, remarks, source_po_id, po_number, mode, total_amount, created_at, status, sales_invoice_status) FROM stdin;
SO-1787913431922	ASO-01	1a9ecdc8-26c2-43d0-afa5-be8391433134	a9526bb6-5619-409b-b09d-1ba27865e29e	28/08/2026	Converted from APO-01	PO-1787913400472	APO-01	lessing	6300	2026-08-28 12:37:11.937284+02	Approved	t
SO-1787924915443	SSO-01	55ccf395-d46a-454e-9513-aae83101da2e	d02d65f9-efe0-44e6-932d-349ecea8c060	28/08/2026	Converted from SPO-01	PO-1787922279695	SPO-01	tonage	1310679.61	2026-08-28 15:48:35.462422+02	Approved	t
SO-1788262533568	RSO-01	711212e2-0af4-48a0-9dcc-c27908e0bc57	34dd96a3-b51b-4da5-8d62-e20e624644a8	01/09/2026	Converted from RPO-02	PO-1788262510467	RPO-02	lessing	3496500	2026-09-01 13:35:33.591688+02	Approved	t
SO-1788498937953	RSO-02	711212e2-0af4-48a0-9dcc-c27908e0bc57	1958fe64-2af0-4d38-ba91-19d5283f1f03	04/09/2026	Converted from RPO-04	PO-1788498877421	RPO-04	lessing	130500	2026-09-04 07:15:37.972966+02	Approved	f
SO-1788957773762	RSO-03	711212e2-0af4-48a0-9dcc-c27908e0bc57	34dd96a3-b51b-4da5-8d62-e20e624644a8	09/09/2026	Converted from RPO-05	PO-1788957737002	RPO-05	lessing	312000	2026-09-09 14:42:53.814296+02	Approved	t
\.


--
-- TOC entry 4179 (class 0 OID 83080)
-- Dependencies: 248
-- Data for Name: supplier_payments; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.supplier_payments (id, payment_number, supplier_id, supplier_name, payment_date, payment_mode, amount, purchase_invoice_id, remarks, created_at, invoice_mode, approved, organization_id, attachment_names, attachment_files) FROM stdin;
SP-1789024944236	SP-02	SUP-1788256048434	Godavari Cocos Suppliers Pvt Ltd	2026-09-10	UPI	119000	\N	Good Services	2026-09-10	Cumulative	t	711212e2-0af4-48a0-9dcc-c27908e0bc57	[]	[]
SP-1789024919314	SP-01	SUP-1788256048434	Godavari Cocos Suppliers Pvt Ltd	2026-09-10	UPI	2500694	PINV-1788499121518	Good Services	2026-09-10	Invoice by Invoice	t	711212e2-0af4-48a0-9dcc-c27908e0bc57	[]	[]
SP-1789025710850	SP-03	SUP-1788498304343	Kerala Cocos Suppliers Pvt Ltd 	2026-09-10	Cash	9200000	PINV-1789025525558	\N	2026-09-10	Invoice by Invoice	t	711212e2-0af4-48a0-9dcc-c27908e0bc57	[]	[]
SP-1789025754020	SP-04	SUP-1788498304343	Kerala Cocos Suppliers Pvt Ltd 	2026-09-10	UPI	319500	\N	Good Services	2026-09-10	Cumulative	t	711212e2-0af4-48a0-9dcc-c27908e0bc57	[]	[]
\.


--
-- TOC entry 4180 (class 0 OID 83089)
-- Dependencies: 249
-- Data for Name: suppliers; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.suppliers (id, code, name, type, state, address, mobile, whatsapp, contact_person, contact_person1, contact_no1, contact_person2, contact_no2, opening_balance, status, created_at, organization_id, contact_person3, contact_no3) FROM stdin;
SUP-1787913315712	AS-01	Khaleel Cocos Pvt Ltd 	Local	Telangana									0	Active	2026-08-28	1a9ecdc8-26c2-43d0-afa5-be8391433134	\N	\N
SUP-1787921659367	SS-01	MVS Coconuts	National	Tamil Nadu				Prasanna					0	Active	2026-08-28	55ccf395-d46a-454e-9513-aae83101da2e	\N	\N
SUP-1788256048434	RS-01	Godavari Cocos Suppliers Pvt Ltd	Local	Andhra Pradesh	Godavari 	9000200006	9000200006						0	Active	2026-09-01	711212e2-0af4-48a0-9dcc-c27908e0bc57		
SUP-1788349966996	SS-02	MALLESH TRADERS - HONNALI	National	Karnataka									1442510	Active	2026-09-02	55ccf395-d46a-454e-9513-aae83101da2e		
SUP-1788498304343	RS-02	Kerala Cocos Suppliers Pvt Ltd 	Local	Kerala	Jangaon 	9989456325	9961256345	9965871523		9985452365			0	Active	2026-09-04	711212e2-0af4-48a0-9dcc-c27908e0bc57		
SUP-1788520899559	SS-03	RJY BUJJI	Local	Andhra Pradesh	KORUMAMIDI	9848117777	9848117777						0	Active	2026-09-04	55ccf395-d46a-454e-9513-aae83101da2e		
SUP-1790762903609	SS-04	KALAVALAPALLI RAMA KRISHNA	National	Andhra Pradesh	KALAVALAPALLI	9949995366	9949995366						0	Active	2026-09-30	55ccf395-d46a-454e-9513-aae83101da2e		
\.


--
-- TOC entry 4181 (class 0 OID 83098)
-- Dependencies: 250
-- Data for Name: user_branches; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_branches (id, user_id, branch_id, is_default, created_at, updated_at) FROM stdin;
c130ffbf-e37b-49fa-9d07-177879d45213	3c48d362-41bb-43b4-acd9-2a25cff169d8	fa4fc0c4-3572-40a9-af99-ae3bc06362de	f	2026-08-28 14:43:22.687091+02	2026-08-28 14:43:22.687091+02
5025fda0-0a18-4b03-918c-9ea7c49297f3	3c48d362-41bb-43b4-acd9-2a25cff169d8	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	t	2026-08-28 14:43:22.687091+02	2026-08-28 14:43:22.687091+02
a01a0f4d-4d06-4dc6-8ce8-27e7a4749c15	6209c5ed-7735-421a-ad6a-8847a63092ef	fa4fc0c4-3572-40a9-af99-ae3bc06362de	t	2026-08-28 14:43:38.029372+02	2026-08-28 14:43:38.029372+02
4eae9ad2-4e05-48be-94e7-46baeb995359	6209c5ed-7735-421a-ad6a-8847a63092ef	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	f	2026-08-28 14:43:38.029372+02	2026-08-28 14:43:38.029372+02
64205d2b-834a-4657-abd9-33e63a240efb	3587588d-8864-4458-8bc9-a60eaaed1a3b	fa4fc0c4-3572-40a9-af99-ae3bc06362de	f	2026-08-28 14:43:53.326371+02	2026-08-28 14:43:53.326371+02
7695601a-e663-452e-abc6-953723a6378b	3587588d-8864-4458-8bc9-a60eaaed1a3b	dea3d2a6-96b1-42fc-a4c6-827f994c1ff4	t	2026-08-28 14:43:53.326371+02	2026-08-28 14:43:53.326371+02
0621305a-d32b-4e2b-bddc-0b6267e5da97	ab88e6d6-ed50-47db-af3b-82a187b2fe34	85208b82-f731-476b-be46-6de9fd47f757	t	2026-09-01 09:04:02.844165+02	2026-09-01 09:04:02.844165+02
55d99cc1-c4ae-48cf-b677-272e8bac22ac	ab88e6d6-ed50-47db-af3b-82a187b2fe34	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	f	2026-09-01 09:04:02.844165+02	2026-09-01 09:04:02.844165+02
3dd2e9ce-18b1-41d8-b048-8e6b73ddb546	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	85208b82-f731-476b-be46-6de9fd47f757	t	2026-09-03 09:32:24.572547+02	2026-09-03 09:32:24.572547+02
4bf160b7-adce-4464-b7d2-387815209a67	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	f8c8804f-db5c-4abb-82fc-33095a8f7ba8	f	2026-09-03 09:32:24.572547+02	2026-09-03 09:32:24.572547+02
967b2626-2319-458b-8116-cef6bfdf3b90	06b64a50-60d0-48c1-a502-981fcdba184b	07d1eb2a-76e1-43aa-99da-2f8dfffb66ff	f	2026-09-29 11:46:49.58456+02	2026-09-29 11:46:49.58456+02
555177c9-8bf7-4ff6-9304-fe5da27eeb66	06b64a50-60d0-48c1-a502-981fcdba184b	73e75973-2848-4e15-bc0b-9f12ee50ba59	f	2026-09-29 11:46:49.58456+02	2026-09-29 11:46:49.58456+02
60187afd-9ee9-4491-94f8-11da431aeb19	0aceb539-6ff9-4822-b991-1319ecaa9b2b	73e75973-2848-4e15-bc0b-9f12ee50ba59	f	2026-09-29 11:46:58.974568+02	2026-09-29 11:46:58.974568+02
6fc44e26-df3e-448a-a9f9-a3131009fb8b	6358e26c-9736-41ba-94b7-77450cb3477b	87fdaa8d-0560-4143-83ea-e6c47f01288b	f	2026-09-30 11:08:49.451703+02	2026-09-30 11:08:49.451703+02
45415b74-8c44-48fb-be9b-fd8c28de03ec	6358e26c-9736-41ba-94b7-77450cb3477b	e85dd56d-3b7c-424e-90b2-c3621165f3c0	f	2026-09-30 11:08:49.451703+02	2026-09-30 11:08:49.451703+02
faf678db-654c-42ff-9f8f-1a724baa8c29	e606fc34-ac91-4cd1-8e5a-8441291f9569	e85dd56d-3b7c-424e-90b2-c3621165f3c0	f	2026-09-30 11:11:52.012584+02	2026-09-30 11:11:52.012584+02
7635d3d1-b0f9-4d7a-968d-f73c0a097368	e606fc34-ac91-4cd1-8e5a-8441291f9569	87fdaa8d-0560-4143-83ea-e6c47f01288b	f	2026-09-30 11:11:52.012584+02	2026-09-30 11:11:52.012584+02
\.


--
-- TOC entry 4182 (class 0 OID 83105)
-- Dependencies: 251
-- Data for Name: user_permissions; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.user_permissions (id, user_id, permission_code, created_at) FROM stdin;
3ad27c6a-dac0-4487-a86a-20237e1f9ba8	7cbb38b1-e7db-4742-be13-59fa98c744ab	dashboard.read	2026-08-28 12:30:34.008089+02
5169ab46-55e0-4309-9e07-6adc33f2616d	7cbb38b1-e7db-4742-be13-59fa98c744ab	dashboard.create	2026-08-28 12:30:34.008089+02
b09115d4-f0fa-427b-9aac-530ac148a16e	7cbb38b1-e7db-4742-be13-59fa98c744ab	dashboard.edit	2026-08-28 12:30:34.008089+02
248f199f-9a0e-4a88-bcab-519cba6be0fc	7cbb38b1-e7db-4742-be13-59fa98c744ab	dashboard.delete	2026-08-28 12:30:34.008089+02
e4f9f78d-27e0-4aa5-beb9-86d096655e94	7cbb38b1-e7db-4742-be13-59fa98c744ab	dashboard.approve	2026-08-28 12:30:34.008089+02
d317ee49-8733-4b55-94d1-b2b6313d73ab	7cbb38b1-e7db-4742-be13-59fa98c744ab	organization.read	2026-08-28 12:30:34.008089+02
634179ee-1db4-47d1-91bf-c5f5ad973705	7cbb38b1-e7db-4742-be13-59fa98c744ab	organization.create	2026-08-28 12:30:34.008089+02
6c26995e-7370-4242-83fd-357f1183e3d5	7cbb38b1-e7db-4742-be13-59fa98c744ab	organization.edit	2026-08-28 12:30:34.008089+02
575493f0-99d1-4659-ad36-4ac100df54f3	7cbb38b1-e7db-4742-be13-59fa98c744ab	organization.delete	2026-08-28 12:30:34.008089+02
7957aff5-dbbf-47d4-9c6e-51f59ce1e152	7cbb38b1-e7db-4742-be13-59fa98c744ab	organization.approve	2026-08-28 12:30:34.008089+02
6fb079e1-5d9a-49eb-b2ad-805e520a0e39	7cbb38b1-e7db-4742-be13-59fa98c744ab	item.read	2026-08-28 12:30:34.008089+02
305836d3-5fcf-48d5-9ba6-e1b2731592ac	7cbb38b1-e7db-4742-be13-59fa98c744ab	item.create	2026-08-28 12:30:34.008089+02
f5695447-f782-415e-b630-8922f2f2d002	7cbb38b1-e7db-4742-be13-59fa98c744ab	item.edit	2026-08-28 12:30:34.008089+02
ba16fa9c-d0f3-4a23-b51c-6501d542e045	7cbb38b1-e7db-4742-be13-59fa98c744ab	item.delete	2026-08-28 12:30:34.008089+02
c30acada-1146-4cd7-afb3-2448e27325ed	7cbb38b1-e7db-4742-be13-59fa98c744ab	item.approve	2026-08-28 12:30:34.008089+02
e927372a-a0d4-4f0a-812b-75ee17257df3	7cbb38b1-e7db-4742-be13-59fa98c744ab	gunnybag.read	2026-08-28 12:30:34.008089+02
dd8719c4-b6db-4019-b615-938ffac77063	7cbb38b1-e7db-4742-be13-59fa98c744ab	gunnybag.create	2026-08-28 12:30:34.008089+02
b3f39518-5f48-4ab4-93cc-36d4a954188a	7cbb38b1-e7db-4742-be13-59fa98c744ab	gunnybag.edit	2026-08-28 12:30:34.008089+02
3024660c-83f5-4437-aa7a-234bd07423e4	7cbb38b1-e7db-4742-be13-59fa98c744ab	gunnybag.delete	2026-08-28 12:30:34.008089+02
fc0b4176-65b4-4fc4-8cba-4ee15cab4836	7cbb38b1-e7db-4742-be13-59fa98c744ab	gunnybag.approve	2026-08-28 12:30:34.008089+02
a2cb611a-7b4a-4737-9ec9-95d4f1942d1a	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier.read	2026-08-28 12:30:34.008089+02
587f6c02-5923-479b-967b-339ac44c6067	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier.create	2026-08-28 12:30:34.008089+02
03ec7cf8-0cb0-4465-8d61-2b6083cfe476	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier.edit	2026-08-28 12:30:34.008089+02
00c24ca1-4b15-4882-97a5-c09a000fe451	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier.delete	2026-08-28 12:30:34.008089+02
d4feea2c-2d88-47f8-81c0-2c161fef5c7f	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier.approve	2026-08-28 12:30:34.008089+02
2d616ff3-ed61-43f5-b9cd-c127e5a148bb	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer.read	2026-08-28 12:30:34.008089+02
924a2bbe-1c27-4649-9809-f0bd8c4bf568	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer.create	2026-08-28 12:30:34.008089+02
c4c0e2a9-7ca2-46b1-be63-c8c3ed05345b	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer.edit	2026-08-28 12:30:34.008089+02
696d4e38-c19e-4a96-bc4f-479b5572dbe3	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer.delete	2026-08-28 12:30:34.008089+02
b1b1a9a3-e967-4f3e-8be9-e3c40db20af9	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer.approve	2026-08-28 12:30:34.008089+02
37bf9820-91fd-4cb3-a196-ff031ce4d056	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour.read	2026-08-28 12:30:34.008089+02
46c60861-f273-4bf3-a731-e290a7124f70	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour.create	2026-08-28 12:30:34.008089+02
372873a5-b866-4b49-a174-92847f5800b1	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour.edit	2026-08-28 12:30:34.008089+02
0bceb44c-34ec-4247-8815-b012ea0618f9	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour.delete	2026-08-28 12:30:34.008089+02
b7672cc7-e3bc-4e9a-8489-1d65f427d06c	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour.approve	2026-08-28 12:30:34.008089+02
49906830-ba27-4244-bc55-7b044d764db7	7cbb38b1-e7db-4742-be13-59fa98c744ab	bagpurchase.read	2026-08-28 12:30:34.008089+02
9da988cf-58cd-471b-82e7-f4f90cb78a9c	7cbb38b1-e7db-4742-be13-59fa98c744ab	bagpurchase.create	2026-08-28 12:30:34.008089+02
2622a41e-4f09-4826-9a1d-978609bb67ba	7cbb38b1-e7db-4742-be13-59fa98c744ab	bagpurchase.edit	2026-08-28 12:30:34.008089+02
43ac9956-da6a-4369-a4c4-5b96101d593c	7cbb38b1-e7db-4742-be13-59fa98c744ab	bagpurchase.delete	2026-08-28 12:30:34.008089+02
d77e5686-4c9a-4425-87b2-686bd0580452	7cbb38b1-e7db-4742-be13-59fa98c744ab	bagpurchase.approve	2026-08-28 12:30:34.008089+02
3458d68c-1b13-4ea7-b2c4-7355d2a8c126	7cbb38b1-e7db-4742-be13-59fa98c744ab	roles.read	2026-08-28 12:30:34.008089+02
c78c8048-933b-4846-a330-bc94d4975cb9	7cbb38b1-e7db-4742-be13-59fa98c744ab	roles.create	2026-08-28 12:30:34.008089+02
2b7c0cba-d926-4145-890e-d14314b8713e	7cbb38b1-e7db-4742-be13-59fa98c744ab	roles.edit	2026-08-28 12:30:34.008089+02
c0abf5a1-5809-4a6c-873c-d6476aafd46a	7cbb38b1-e7db-4742-be13-59fa98c744ab	roles.delete	2026-08-28 12:30:34.008089+02
046531a1-c17d-42ac-bbe7-b5d7d3fd75ad	7cbb38b1-e7db-4742-be13-59fa98c744ab	roles.approve	2026-08-28 12:30:34.008089+02
4520c9d8-fab0-4e70-a859-ff8785123dd4	7cbb38b1-e7db-4742-be13-59fa98c744ab	users.read	2026-08-28 12:30:34.008089+02
29a6ebe8-39b6-492f-bf90-947b769ec7ab	7cbb38b1-e7db-4742-be13-59fa98c744ab	users.create	2026-08-28 12:30:34.008089+02
8da9fd57-d96d-4879-a22d-11f4d46989dd	7cbb38b1-e7db-4742-be13-59fa98c744ab	users.edit	2026-08-28 12:30:34.008089+02
c9c3b242-5e85-4cad-bce9-0fb203098bbf	7cbb38b1-e7db-4742-be13-59fa98c744ab	users.delete	2026-08-28 12:30:34.008089+02
138f4f9b-7627-4800-804e-1bfa5e03daa8	7cbb38b1-e7db-4742-be13-59fa98c744ab	users.approve	2026-08-28 12:30:34.008089+02
6492d228-ed0d-48df-bda3-25535ce7ffe5	7cbb38b1-e7db-4742-be13-59fa98c744ab	user-permission.read	2026-08-28 12:30:34.008089+02
35dcdb02-b5a8-4900-9915-3d734edde382	7cbb38b1-e7db-4742-be13-59fa98c744ab	user-permission.create	2026-08-28 12:30:34.008089+02
dbd28df8-6084-465a-8ab3-f12bbfdc121a	7cbb38b1-e7db-4742-be13-59fa98c744ab	user-permission.edit	2026-08-28 12:30:34.008089+02
ce84c89b-65c1-4c2d-a92e-bb62ef95e87e	7cbb38b1-e7db-4742-be13-59fa98c744ab	user-permission.delete	2026-08-28 12:30:34.008089+02
8cf4df29-f2b9-47e9-a649-0ded3d2ac81d	7cbb38b1-e7db-4742-be13-59fa98c744ab	user-permission.approve	2026-08-28 12:30:34.008089+02
b1846c0e-22aa-48f9-9b83-fa027c6ea0e7	7cbb38b1-e7db-4742-be13-59fa98c744ab	branches.read	2026-08-28 12:30:34.008089+02
d6a4821a-8acb-47d7-b3de-dc9f707d47de	7cbb38b1-e7db-4742-be13-59fa98c744ab	branches.create	2026-08-28 12:30:34.008089+02
19b91f6f-e30b-4faa-aad5-5b496638d2b3	7cbb38b1-e7db-4742-be13-59fa98c744ab	branches.edit	2026-08-28 12:30:34.008089+02
dbc38cee-d571-4bbf-945c-d459d0b0c3e4	7cbb38b1-e7db-4742-be13-59fa98c744ab	branches.delete	2026-08-28 12:30:34.008089+02
c75dd40f-1c52-41e8-a539-eb606facb04c	7cbb38b1-e7db-4742-be13-59fa98c744ab	branches.approve	2026-08-28 12:30:34.008089+02
79047d21-43d4-46b8-870e-405732db8f94	7cbb38b1-e7db-4742-be13-59fa98c744ab	branch-master.read	2026-08-28 12:30:34.008089+02
ce998e55-9ae0-456f-8de0-f0209095b4fc	7cbb38b1-e7db-4742-be13-59fa98c744ab	branch-master.create	2026-08-28 12:30:34.008089+02
e07c1110-73ca-4e88-b940-606714eedae4	7cbb38b1-e7db-4742-be13-59fa98c744ab	branch-master.edit	2026-08-28 12:30:34.008089+02
343cb2a0-616d-4248-84b1-d7824bb2f55a	7cbb38b1-e7db-4742-be13-59fa98c744ab	branch-master.delete	2026-08-28 12:30:34.008089+02
31fd56d4-55ff-4fb2-94dc-9472681882fd	7cbb38b1-e7db-4742-be13-59fa98c744ab	branch-master.approve	2026-08-28 12:30:34.008089+02
bb71dc68-fc3c-4d51-bc7f-b1e8f4904002	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-order.read	2026-08-28 12:30:34.008089+02
05e7212d-4ce2-492f-858a-7af2dc8c1db6	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-order.create	2026-08-28 12:30:34.008089+02
d9d5044b-8dad-405d-af54-309ea5ed0679	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-order.edit	2026-08-28 12:30:34.008089+02
1f95c5c4-ca0b-4c16-80a0-f6bc1366c90d	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-order.delete	2026-08-28 12:30:34.008089+02
a0ffa732-58c1-40fd-82fd-3a26b9219e52	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-order.approve	2026-08-28 12:30:34.008089+02
208fc2aa-20f7-4cc0-87ea-7f43d62ba7c0	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-invoice.read	2026-08-28 12:30:34.008089+02
50876512-bc00-4b41-bddd-14c549ab556e	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-invoice.create	2026-08-28 12:30:34.008089+02
d2edf932-be8d-4af7-9e9d-4d5048e80a83	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-invoice.edit	2026-08-28 12:30:34.008089+02
659e001f-a954-46e9-b920-a40b18820fd6	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-invoice.delete	2026-08-28 12:30:34.008089+02
8d1c6e2c-46ef-4eac-aa58-8a8188f3ea12	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-invoice.approve	2026-08-28 12:30:34.008089+02
fc8e05de-af93-4d4a-a27c-5b660f5decbb	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales.read	2026-08-28 12:30:34.008089+02
00168d50-fc9e-45f1-b8a8-01187fdb3874	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales.create	2026-08-28 12:30:34.008089+02
2869ef24-42dd-4571-ad31-0a25dbe0c677	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales.edit	2026-08-28 12:30:34.008089+02
97a4f78d-16b3-4c8f-ada2-c396421b42a4	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales.delete	2026-08-28 12:30:34.008089+02
bcaffb65-08ea-4064-8f3c-c1cc8d291ecc	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales.approve	2026-08-28 12:30:34.008089+02
45497b3c-cca3-4c8f-95ea-b76c6f19ae84	7cbb38b1-e7db-4742-be13-59fa98c744ab	loading-dispatch.read	2026-08-28 12:30:34.008089+02
3c7d0b43-0852-4af9-9533-ecdc1a8ead37	7cbb38b1-e7db-4742-be13-59fa98c744ab	loading-dispatch.create	2026-08-28 12:30:34.008089+02
f3334ff8-a095-49a5-961e-36e64b29e26d	7cbb38b1-e7db-4742-be13-59fa98c744ab	loading-dispatch.edit	2026-08-28 12:30:34.008089+02
5aa352fb-a57a-4fcd-a937-c6f9f0242d95	7cbb38b1-e7db-4742-be13-59fa98c744ab	loading-dispatch.delete	2026-08-28 12:30:34.008089+02
207f5902-2fa6-4744-b2f0-7a7f63778196	7cbb38b1-e7db-4742-be13-59fa98c744ab	loading-dispatch.approve	2026-08-28 12:30:34.008089+02
02daefa7-8393-433b-9a04-a90fe0eaa0cf	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-receipt.read	2026-08-28 12:30:34.008089+02
4d1f611f-c430-49fd-9ca4-2f90ccc7c7ca	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-receipt.create	2026-08-28 12:30:34.008089+02
80ea522c-c226-411f-84ad-d6475418c029	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-receipt.edit	2026-08-28 12:30:34.008089+02
889d778b-5038-4be0-97d9-c0c6dd761a50	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-receipt.delete	2026-08-28 12:30:34.008089+02
d19d20b5-1724-436b-9ad6-b3d410fa09ea	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-receipt.approve	2026-08-28 12:30:34.008089+02
2cfe5615-8082-4e7a-ad06-c88942df3bb8	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-payment.read	2026-08-28 12:30:34.008089+02
3c6b367c-0658-4430-bf40-500b18c61f3f	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-payment.create	2026-08-28 12:30:34.008089+02
ea5e2741-4795-4bcc-b416-21e1de6f378d	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-payment.edit	2026-08-28 12:30:34.008089+02
f48b49ce-652c-452f-9cfb-f9abed56656d	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-payment.delete	2026-08-28 12:30:34.008089+02
0ccbe99f-eeff-4295-8682-deb1603281f4	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-payment.approve	2026-08-28 12:30:34.008089+02
a152a49e-5da0-43e9-8477-e705b689766d	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance.read	2026-08-28 12:30:34.008089+02
5754fc9e-946c-450c-8a6d-58955be69721	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance.create	2026-08-28 12:30:34.008089+02
78f0f733-468a-49c5-b811-6ea423a36c10	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance.edit	2026-08-28 12:30:34.008089+02
a7c28ae6-f5eb-46b6-bebc-8c52527550c0	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance.delete	2026-08-28 12:30:34.008089+02
8cb75cc6-dd58-432c-9a62-17b90b193060	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance.approve	2026-08-28 12:30:34.008089+02
3c4ea132-9c34-4792-8257-e41878dedda0	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-register.read	2026-08-28 12:30:34.008089+02
07ee56ed-bfa8-4ea7-9f3a-ea8399736b89	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-register.create	2026-08-28 12:30:34.008089+02
450596e3-7752-41b1-941b-d632cd1cf30d	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-register.edit	2026-08-28 12:30:34.008089+02
f1c2d42f-9579-4424-9f32-d2ec1e732bab	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-register.delete	2026-08-28 12:30:34.008089+02
03d27892-312e-4dac-911e-72176d4d4c81	7cbb38b1-e7db-4742-be13-59fa98c744ab	purchase-register.approve	2026-08-28 12:30:34.008089+02
a79ce589-5536-4399-9ccf-bb4b018ff0de	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales-register.read	2026-08-28 12:30:34.008089+02
a51c3725-e030-4008-80dc-85875c6d5b36	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales-register.create	2026-08-28 12:30:34.008089+02
ff0aa0de-86f0-4d7a-8901-6439d0924825	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales-register.edit	2026-08-28 12:30:34.008089+02
d99c8f9e-2f33-43b2-a2e8-789956f39e9f	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales-register.delete	2026-08-28 12:30:34.008089+02
4e51d3b4-2a92-4e20-a6b6-76fdcfc69e71	7cbb38b1-e7db-4742-be13-59fa98c744ab	sales-register.approve	2026-08-28 12:30:34.008089+02
7fe9322a-2adf-4845-a384-b231aea9fec4	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-statement.read	2026-08-28 12:30:34.008089+02
c8aecd70-f574-481e-8481-1d1889c2df64	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-statement.create	2026-08-28 12:30:34.008089+02
9a39a600-9563-4d30-ab10-76b89a854163	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-statement.edit	2026-08-28 12:30:34.008089+02
e0c47526-a338-4faf-868e-e44e05fea9bf	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-statement.delete	2026-08-28 12:30:34.008089+02
22f60a59-70eb-4759-abce-6e54f48fe394	7cbb38b1-e7db-4742-be13-59fa98c744ab	supplier-statement.approve	2026-08-28 12:30:34.008089+02
927cfec1-79ea-49e7-ae9a-670474cfdf9a	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-statement.read	2026-08-28 12:30:34.008089+02
8afac8c1-b70f-4f1f-9ea7-e3930a6d8296	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-statement.create	2026-08-28 12:30:34.008089+02
fd75ab9c-8d08-463d-9980-bf9b44004ae4	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-statement.edit	2026-08-28 12:30:34.008089+02
da0a78ca-bb2a-4a7f-a7bb-316a4a03c3c8	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-statement.delete	2026-08-28 12:30:34.008089+02
1fd6c092-eeb0-4ef2-9579-fb8bc711503d	7cbb38b1-e7db-4742-be13-59fa98c744ab	customer-statement.approve	2026-08-28 12:30:34.008089+02
8519b1cc-d397-46ec-ac2e-ebe6affb3e24	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance-report.read	2026-08-28 12:30:34.008089+02
d48dbbe3-a3f6-456d-9da4-3bf0d877cca0	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance-report.create	2026-08-28 12:30:34.008089+02
7a00e8af-ed58-4e71-895e-5ebfd4045ced	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance-report.edit	2026-08-28 12:30:34.008089+02
4fa6538b-eb95-4940-bc6c-a08c20ea98d3	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance-report.delete	2026-08-28 12:30:34.008089+02
08a97b1b-0fcc-4a9d-a01a-b52498424aab	7cbb38b1-e7db-4742-be13-59fa98c744ab	labour-attendance-report.approve	2026-08-28 12:30:34.008089+02
7d23f14f-7b5d-4686-924c-cda71583327a	7cbb38b1-e7db-4742-be13-59fa98c744ab	pending-dispatch.read	2026-08-28 12:30:34.008089+02
ae62d35d-59a9-4505-9094-3a157e41304a	7cbb38b1-e7db-4742-be13-59fa98c744ab	pending-dispatch.create	2026-08-28 12:30:34.008089+02
a3fdd22a-f575-4534-b385-b175f1fe6e0e	7cbb38b1-e7db-4742-be13-59fa98c744ab	pending-dispatch.edit	2026-08-28 12:30:34.008089+02
addbc78c-bae8-4e8d-93f3-3b995f49a501	7cbb38b1-e7db-4742-be13-59fa98c744ab	pending-dispatch.delete	2026-08-28 12:30:34.008089+02
5cdca539-ef31-46db-9b97-b192a8682ede	7cbb38b1-e7db-4742-be13-59fa98c744ab	pending-dispatch.approve	2026-08-28 12:30:34.008089+02
c9e0936a-3a02-45fc-8ae7-7d042a051cb1	7cbb38b1-e7db-4742-be13-59fa98c744ab	outstanding.read	2026-08-28 12:30:34.008089+02
c8224f03-12ba-4187-9fd5-29ff97835fb8	7cbb38b1-e7db-4742-be13-59fa98c744ab	outstanding.create	2026-08-28 12:30:34.008089+02
39ac67cf-a6e0-44ec-8f05-58ce7dbfbe72	7cbb38b1-e7db-4742-be13-59fa98c744ab	outstanding.edit	2026-08-28 12:30:34.008089+02
cf5a12f8-31a1-4d2f-9f33-262a954d4281	7cbb38b1-e7db-4742-be13-59fa98c744ab	outstanding.delete	2026-08-28 12:30:34.008089+02
a21fb154-2523-439d-b367-d31f68a3ed73	7cbb38b1-e7db-4742-be13-59fa98c744ab	outstanding.approve	2026-08-28 12:30:34.008089+02
4c2072fa-52b1-4de3-81d1-37ec593695e1	3c48d362-41bb-43b4-acd9-2a25cff169d8	dashboard.read	2026-08-28 14:30:03.217179+02
ee5228f7-cde7-48d2-98b2-3900f8cf5657	3c48d362-41bb-43b4-acd9-2a25cff169d8	dashboard.create	2026-08-28 14:30:03.217179+02
6b64a84c-8a46-42c5-933d-13c44bee00a6	3c48d362-41bb-43b4-acd9-2a25cff169d8	dashboard.edit	2026-08-28 14:30:03.217179+02
aad64277-334e-415b-9ae0-e762d684fbb3	3c48d362-41bb-43b4-acd9-2a25cff169d8	dashboard.delete	2026-08-28 14:30:03.217179+02
3032222d-4f46-42d3-84e7-cb54777f7411	3c48d362-41bb-43b4-acd9-2a25cff169d8	dashboard.approve	2026-08-28 14:30:03.217179+02
22a6e793-0d0e-4dda-8d7a-c099d63102d4	3c48d362-41bb-43b4-acd9-2a25cff169d8	organization.read	2026-08-28 14:30:03.217179+02
933e5ff9-78d8-434b-9788-4734d65cbd09	3c48d362-41bb-43b4-acd9-2a25cff169d8	organization.create	2026-08-28 14:30:03.217179+02
efcd1bbd-02cf-4383-bd69-eb1af91d9205	3c48d362-41bb-43b4-acd9-2a25cff169d8	organization.edit	2026-08-28 14:30:03.217179+02
7bc30835-39da-4f9c-b74a-cdfd3e7e9e88	3c48d362-41bb-43b4-acd9-2a25cff169d8	organization.delete	2026-08-28 14:30:03.217179+02
617d1446-ef06-4fd6-8390-a1aeef099638	3c48d362-41bb-43b4-acd9-2a25cff169d8	organization.approve	2026-08-28 14:30:03.217179+02
16bfa29b-1bee-41fb-bdde-21281a1b1627	3c48d362-41bb-43b4-acd9-2a25cff169d8	item.read	2026-08-28 14:30:03.217179+02
ac2d702e-5be8-4f49-80cf-17872adc7a3f	3c48d362-41bb-43b4-acd9-2a25cff169d8	item.create	2026-08-28 14:30:03.217179+02
9bca8b4a-6d61-4265-abb7-02437616edcb	3c48d362-41bb-43b4-acd9-2a25cff169d8	item.edit	2026-08-28 14:30:03.217179+02
8a36d607-b5cd-4edb-a13b-b53a5d809350	3c48d362-41bb-43b4-acd9-2a25cff169d8	item.delete	2026-08-28 14:30:03.217179+02
22d46ae2-d567-40a2-a51a-cb03c80f6596	3c48d362-41bb-43b4-acd9-2a25cff169d8	item.approve	2026-08-28 14:30:03.217179+02
63ae769c-1569-4b85-8226-88d2b837bdd1	3c48d362-41bb-43b4-acd9-2a25cff169d8	gunnybag.read	2026-08-28 14:30:03.217179+02
45eebf1c-1f49-499c-8822-9b07d8a50d45	3c48d362-41bb-43b4-acd9-2a25cff169d8	gunnybag.create	2026-08-28 14:30:03.217179+02
1e73e73f-2935-4e79-812e-b38ecc953524	3c48d362-41bb-43b4-acd9-2a25cff169d8	gunnybag.edit	2026-08-28 14:30:03.217179+02
81459dab-92ff-4ca3-811f-b35472b230f2	3c48d362-41bb-43b4-acd9-2a25cff169d8	gunnybag.delete	2026-08-28 14:30:03.217179+02
deb3d7ba-8453-4f01-9018-1b5f9311fca9	3c48d362-41bb-43b4-acd9-2a25cff169d8	gunnybag.approve	2026-08-28 14:30:03.217179+02
d69c1880-a92f-46ff-aeae-ae18fab5b77b	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier.read	2026-08-28 14:30:03.217179+02
df5911a2-264e-43fb-850e-9c2eecaa26a8	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier.create	2026-08-28 14:30:03.217179+02
a48bbd12-ca1a-44eb-99a5-d62ad501aff6	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier.edit	2026-08-28 14:30:03.217179+02
f1428e60-ea35-4264-b1a2-2aafe6bd06be	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier.delete	2026-08-28 14:30:03.217179+02
e4172712-b543-4c29-ba63-e29c7897f206	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier.approve	2026-08-28 14:30:03.217179+02
87c694c5-0599-4824-9bab-70e196632975	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer.read	2026-08-28 14:30:03.217179+02
6b0d1d32-f802-4bdc-b7ee-f3c70490c556	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer.create	2026-08-28 14:30:03.217179+02
6bc2ceb6-dc99-4931-9e0c-33fc21a86615	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer.edit	2026-08-28 14:30:03.217179+02
0d67e3db-3841-4c95-957b-b886ce318021	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer.delete	2026-08-28 14:30:03.217179+02
0a3ec3bc-c30e-4868-ae63-f0a7320b144f	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer.approve	2026-08-28 14:30:03.217179+02
1e575f4e-3697-46e2-8a62-7a7b459642a8	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour.read	2026-08-28 14:30:03.217179+02
5191c031-8ecb-48df-a474-7eca4af2a92f	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour.create	2026-08-28 14:30:03.217179+02
aa363878-bff5-4fca-868f-77348a4c6d3c	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour.edit	2026-08-28 14:30:03.217179+02
db0a461b-4115-4607-89a5-d98726455864	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour.delete	2026-08-28 14:30:03.217179+02
f1dc5732-a7da-4b17-bacb-9ae3fdb11bb3	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour.approve	2026-08-28 14:30:03.217179+02
2ed6910e-712e-403f-a11f-a706823f8727	3c48d362-41bb-43b4-acd9-2a25cff169d8	bagpurchase.read	2026-08-28 14:30:03.217179+02
b2e847e2-cd21-4016-b7f3-9769f925cc40	3c48d362-41bb-43b4-acd9-2a25cff169d8	bagpurchase.create	2026-08-28 14:30:03.217179+02
9e99367f-784a-4912-a064-57970c645a03	3c48d362-41bb-43b4-acd9-2a25cff169d8	bagpurchase.edit	2026-08-28 14:30:03.217179+02
d001a5d2-7436-448e-8ff7-c60def7a3d64	3c48d362-41bb-43b4-acd9-2a25cff169d8	bagpurchase.delete	2026-08-28 14:30:03.217179+02
805ed009-f722-475a-9a19-1235aff5ff0b	3c48d362-41bb-43b4-acd9-2a25cff169d8	bagpurchase.approve	2026-08-28 14:30:03.217179+02
387bf0a9-9495-45af-b2b5-4015104dd45d	3c48d362-41bb-43b4-acd9-2a25cff169d8	roles.read	2026-08-28 14:30:03.217179+02
55019ecc-5dda-49fc-b60c-0d78b1a3e3a7	3c48d362-41bb-43b4-acd9-2a25cff169d8	roles.create	2026-08-28 14:30:03.217179+02
7bde97d6-6ff2-43a3-b87c-9ad64e0c8ce4	3c48d362-41bb-43b4-acd9-2a25cff169d8	roles.edit	2026-08-28 14:30:03.217179+02
7995039c-9661-42e9-ad2c-a7fa1c96116a	3c48d362-41bb-43b4-acd9-2a25cff169d8	roles.delete	2026-08-28 14:30:03.217179+02
da756564-d5d4-4911-af24-24ac11b451cc	3c48d362-41bb-43b4-acd9-2a25cff169d8	roles.approve	2026-08-28 14:30:03.217179+02
03701bdc-a095-4af4-998c-d0763687ac2c	3c48d362-41bb-43b4-acd9-2a25cff169d8	users.read	2026-08-28 14:30:03.217179+02
341273e1-0dc6-4abd-995f-b6d552498924	3c48d362-41bb-43b4-acd9-2a25cff169d8	users.create	2026-08-28 14:30:03.217179+02
9d8a3a57-98df-4bda-8199-bf2e8361b3bb	3c48d362-41bb-43b4-acd9-2a25cff169d8	users.edit	2026-08-28 14:30:03.217179+02
1f675d1e-e4f4-4d1a-984f-cc8f8c3df360	3c48d362-41bb-43b4-acd9-2a25cff169d8	users.delete	2026-08-28 14:30:03.217179+02
38c2a02b-be4d-45fa-9d1d-a8f912811c13	3c48d362-41bb-43b4-acd9-2a25cff169d8	users.approve	2026-08-28 14:30:03.217179+02
18b9a412-c732-4674-97ad-e34e5c1d3e6f	3c48d362-41bb-43b4-acd9-2a25cff169d8	user-permission.read	2026-08-28 14:30:03.217179+02
700d98fb-714a-4fae-91ae-508811c3b540	3c48d362-41bb-43b4-acd9-2a25cff169d8	user-permission.create	2026-08-28 14:30:03.217179+02
aada44fd-cadd-422c-a200-a1b5640dfd03	3c48d362-41bb-43b4-acd9-2a25cff169d8	user-permission.edit	2026-08-28 14:30:03.217179+02
b4da832c-dd77-4f1a-8a88-e2a6abd10712	3c48d362-41bb-43b4-acd9-2a25cff169d8	user-permission.delete	2026-08-28 14:30:03.217179+02
f9aaa26b-e186-45e4-ad55-4e1b18826469	3c48d362-41bb-43b4-acd9-2a25cff169d8	user-permission.approve	2026-08-28 14:30:03.217179+02
b410047b-f61c-4792-b6ab-f96963d251e4	3c48d362-41bb-43b4-acd9-2a25cff169d8	branches.read	2026-08-28 14:30:03.217179+02
9177f520-04dc-4b3b-831f-c50fcbe9eedc	3c48d362-41bb-43b4-acd9-2a25cff169d8	branches.create	2026-08-28 14:30:03.217179+02
ab38a6ae-47b1-45f6-b4e1-023335d9024d	3c48d362-41bb-43b4-acd9-2a25cff169d8	branches.edit	2026-08-28 14:30:03.217179+02
c73850ea-0a12-4cad-bda5-bb53b939a133	3c48d362-41bb-43b4-acd9-2a25cff169d8	branches.delete	2026-08-28 14:30:03.217179+02
06d94107-a31f-4de2-999e-af44545fa8c6	3c48d362-41bb-43b4-acd9-2a25cff169d8	branches.approve	2026-08-28 14:30:03.217179+02
1c3c6c37-e8a9-46a4-9fbe-95210b28b467	3c48d362-41bb-43b4-acd9-2a25cff169d8	branch-master.read	2026-08-28 14:30:03.217179+02
3f6a1eec-6c1b-419f-8a3a-31f070ca9721	3c48d362-41bb-43b4-acd9-2a25cff169d8	branch-master.create	2026-08-28 14:30:03.217179+02
b696b8f6-b04f-4556-8e21-31173b010c58	3c48d362-41bb-43b4-acd9-2a25cff169d8	branch-master.edit	2026-08-28 14:30:03.217179+02
a8d9b202-b5d2-4e54-83e6-a58cebd2bf2d	3c48d362-41bb-43b4-acd9-2a25cff169d8	branch-master.delete	2026-08-28 14:30:03.217179+02
1318d5c8-5dba-4ef9-98ba-149311deb089	3c48d362-41bb-43b4-acd9-2a25cff169d8	branch-master.approve	2026-08-28 14:30:03.217179+02
dcb83318-df99-4e4c-8a3c-45bd923e9886	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-order.read	2026-08-28 14:30:03.217179+02
faa04484-e4c0-49c2-b453-0e1b44fbf940	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-order.create	2026-08-28 14:30:03.217179+02
bae49a30-d282-4aae-8c2d-9b46c957587b	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-order.edit	2026-08-28 14:30:03.217179+02
e36a59bb-36b3-44e9-aa35-d0e745dcb232	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-order.delete	2026-08-28 14:30:03.217179+02
90952bcb-7339-49e1-9fb2-52dff260db91	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-order.approve	2026-08-28 14:30:03.217179+02
8594f09b-627e-45da-8454-af9c12deeb12	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-invoice.read	2026-08-28 14:30:03.217179+02
0e21522a-17ce-4750-bf85-4fa361522e4a	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-invoice.create	2026-08-28 14:30:03.217179+02
d93e702c-8cd8-4fb6-888b-77b93cf59c82	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-invoice.edit	2026-08-28 14:30:03.217179+02
facf8e96-7c2d-42bc-8412-d20bf48a51ef	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-invoice.delete	2026-08-28 14:30:03.217179+02
01b315b7-6035-4332-a8fc-6994cafdd985	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-invoice.approve	2026-08-28 14:30:03.217179+02
6c5797c0-2316-405b-9124-b2d8f470f440	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales.read	2026-08-28 14:30:03.217179+02
0a74e341-846b-4ca2-b30b-1e38f57d4f3f	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales.create	2026-08-28 14:30:03.217179+02
a11b6a16-024f-48e3-988e-086e898ba075	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales.edit	2026-08-28 14:30:03.217179+02
112c5d0d-ecdd-4a46-b852-4e704c16e72d	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales.delete	2026-08-28 14:30:03.217179+02
0afa829b-518e-495a-a0af-eb51c9bd11c2	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales.approve	2026-08-28 14:30:03.217179+02
8026a5a9-d7fc-4cd6-9af3-0c0d894950ca	3c48d362-41bb-43b4-acd9-2a25cff169d8	loading-dispatch.read	2026-08-28 14:30:03.217179+02
fcf48ffb-fc01-4faf-a583-1bc8593a898a	3c48d362-41bb-43b4-acd9-2a25cff169d8	loading-dispatch.create	2026-08-28 14:30:03.217179+02
b1f9ffcf-552b-4769-9caa-997f87e5519f	3c48d362-41bb-43b4-acd9-2a25cff169d8	loading-dispatch.edit	2026-08-28 14:30:03.217179+02
e1a8d630-d662-4761-bf64-58cb55ab6ef1	3c48d362-41bb-43b4-acd9-2a25cff169d8	loading-dispatch.delete	2026-08-28 14:30:03.217179+02
9233e45c-f873-4f45-9f53-be27d8656288	3c48d362-41bb-43b4-acd9-2a25cff169d8	loading-dispatch.approve	2026-08-28 14:30:03.217179+02
be896b25-3c38-42c7-b9b4-ed8447e81984	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-receipt.read	2026-08-28 14:30:03.217179+02
f41e9f5a-bd34-4b60-9674-325897d4abdc	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-receipt.create	2026-08-28 14:30:03.217179+02
167b88da-aedb-4f1c-95a1-cda2a9b552c2	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-receipt.edit	2026-08-28 14:30:03.217179+02
ddecdfef-451a-4efe-a4e8-ae4a8097bef2	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-receipt.delete	2026-08-28 14:30:03.217179+02
09074dbc-32fb-403b-97c1-762f8852b087	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-receipt.approve	2026-08-28 14:30:03.217179+02
afe15123-b1c8-4140-a393-5222bd31ff4b	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-payment.read	2026-08-28 14:30:03.217179+02
757efeab-7ddd-47f7-a62d-2994af7a0fca	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-payment.create	2026-08-28 14:30:03.217179+02
1f8d55b4-18eb-4bad-bbfc-db7477610861	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-payment.edit	2026-08-28 14:30:03.217179+02
6e8737a1-2788-42f6-95ea-5d0cdd92f9bb	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-payment.delete	2026-08-28 14:30:03.217179+02
b5f5750a-771a-4f76-a728-c358b299e798	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-payment.approve	2026-08-28 14:30:03.217179+02
62cf92c9-f5bb-49d2-9a25-b5f31bb837d2	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance.read	2026-08-28 14:30:03.217179+02
7613ac7c-5a8f-42c2-847b-10532c76d034	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance.create	2026-08-28 14:30:03.217179+02
602d0817-1832-464f-acff-4f49104b9197	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance.edit	2026-08-28 14:30:03.217179+02
cb903e73-64ac-4816-a7e8-3d38b83dc74b	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance.delete	2026-08-28 14:30:03.217179+02
b632a83e-113c-429a-8d51-3c43926ef679	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance.approve	2026-08-28 14:30:03.217179+02
756545e3-e70c-42b1-bf19-4bee93d8d311	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-register.read	2026-08-28 14:30:03.217179+02
5902f5a9-b95e-444d-932f-f89859f820d0	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-register.create	2026-08-28 14:30:03.217179+02
5a44f6e9-1368-4191-8aff-9553c988a33e	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-register.edit	2026-08-28 14:30:03.217179+02
2a4b003b-fc6f-46d9-88ef-3f460f220ebf	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-register.delete	2026-08-28 14:30:03.217179+02
944e8726-5914-47e7-bca3-01632430c504	3c48d362-41bb-43b4-acd9-2a25cff169d8	purchase-register.approve	2026-08-28 14:30:03.217179+02
8bb7c634-0c7a-4352-9e2d-ca89b9557ff2	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales-register.read	2026-08-28 14:30:03.217179+02
d1a5c03a-16d6-4418-87e0-eb34b75ee395	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales-register.create	2026-08-28 14:30:03.217179+02
29f8cd1b-82c3-45cf-94b6-d8ed766c1384	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales-register.edit	2026-08-28 14:30:03.217179+02
138d0219-a271-4b88-b677-db2a1be6e6b4	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales-register.delete	2026-08-28 14:30:03.217179+02
db4258fb-aeb3-4dd4-9452-231a3eb4cc8b	3c48d362-41bb-43b4-acd9-2a25cff169d8	sales-register.approve	2026-08-28 14:30:03.217179+02
cbc2283a-63e5-47a6-8e5d-1c4b661dff66	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-statement.read	2026-08-28 14:30:03.217179+02
cf592430-e528-497d-b3a8-6c08b27fde4d	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-statement.create	2026-08-28 14:30:03.217179+02
ac87516d-c91b-4653-bedc-6d1955157f19	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-statement.edit	2026-08-28 14:30:03.217179+02
1ddb5336-da9d-4f13-9d80-20af2d972ef4	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-statement.delete	2026-08-28 14:30:03.217179+02
45165777-816a-434b-bb47-e19d1cb87627	3c48d362-41bb-43b4-acd9-2a25cff169d8	supplier-statement.approve	2026-08-28 14:30:03.217179+02
6a063999-5394-4031-ac1a-970624748a97	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-statement.read	2026-08-28 14:30:03.217179+02
0c90358a-1480-445f-9a77-ebfd9a23338e	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-statement.create	2026-08-28 14:30:03.217179+02
e996a5c5-f6e1-488e-84c8-af5181a72810	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-statement.edit	2026-08-28 14:30:03.217179+02
f814d93c-b316-4f93-bdcb-e9b0187bf840	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-statement.delete	2026-08-28 14:30:03.217179+02
c2ff706e-c38a-42b8-be89-fe6ef9f037c6	3c48d362-41bb-43b4-acd9-2a25cff169d8	customer-statement.approve	2026-08-28 14:30:03.217179+02
ec4edfde-c7d4-4ac6-b13c-e3d51fe1a044	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance-report.read	2026-08-28 14:30:03.217179+02
53759f18-85ab-4e48-b336-8518b91f74d8	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance-report.create	2026-08-28 14:30:03.217179+02
513f56db-7e40-40c3-a8c2-ec8b723b840e	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance-report.edit	2026-08-28 14:30:03.217179+02
b69f2c8f-050e-4cee-b726-a0e663d8ad1c	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance-report.delete	2026-08-28 14:30:03.217179+02
d77cf433-afaa-48ed-bbfb-b68b3d54a209	3c48d362-41bb-43b4-acd9-2a25cff169d8	labour-attendance-report.approve	2026-08-28 14:30:03.217179+02
ace48b96-d078-4f87-b57d-bcf92e859c8a	3c48d362-41bb-43b4-acd9-2a25cff169d8	pending-dispatch.read	2026-08-28 14:30:03.217179+02
b3a8f352-a398-4cd2-9cf0-8a4f6ed2f754	3c48d362-41bb-43b4-acd9-2a25cff169d8	pending-dispatch.create	2026-08-28 14:30:03.217179+02
7f13c2d1-4ec8-425a-9dcd-8cbc9ffb6a2a	3c48d362-41bb-43b4-acd9-2a25cff169d8	pending-dispatch.edit	2026-08-28 14:30:03.217179+02
2fe0430b-3bf8-42bc-bcba-03a485a6158a	3c48d362-41bb-43b4-acd9-2a25cff169d8	pending-dispatch.delete	2026-08-28 14:30:03.217179+02
31aa10ea-444b-47bf-b8a6-0e6565a145c3	3c48d362-41bb-43b4-acd9-2a25cff169d8	pending-dispatch.approve	2026-08-28 14:30:03.217179+02
56cffdd9-94bc-4b36-89a0-2a2daa23ae3d	3c48d362-41bb-43b4-acd9-2a25cff169d8	outstanding.read	2026-08-28 14:30:03.217179+02
d994d238-15f1-42de-b692-77ba37f74af1	3c48d362-41bb-43b4-acd9-2a25cff169d8	outstanding.create	2026-08-28 14:30:03.217179+02
45aa5755-eddf-47fa-8211-0b9d375560ac	3c48d362-41bb-43b4-acd9-2a25cff169d8	outstanding.edit	2026-08-28 14:30:03.217179+02
ab82f3de-b77a-4e11-b906-36af36385b7c	3c48d362-41bb-43b4-acd9-2a25cff169d8	outstanding.delete	2026-08-28 14:30:03.217179+02
6b8b17dc-fd88-41aa-8ebb-65a7e49ec549	3c48d362-41bb-43b4-acd9-2a25cff169d8	outstanding.approve	2026-08-28 14:30:03.217179+02
f5403aaf-4f42-4eaa-bd30-bdc154ef6f12	ab88e6d6-ed50-47db-af3b-82a187b2fe34	dashboard.read	2026-09-01 07:12:49.085266+02
0d682f7a-02d6-4b5a-b18a-dd05a8ccf9e1	ab88e6d6-ed50-47db-af3b-82a187b2fe34	dashboard.create	2026-09-01 07:12:49.085266+02
4e03a208-d4d6-4b9a-9318-518c2e02a963	ab88e6d6-ed50-47db-af3b-82a187b2fe34	dashboard.edit	2026-09-01 07:12:49.085266+02
f36aeefe-bcbe-4878-acdf-feac53f688a6	ab88e6d6-ed50-47db-af3b-82a187b2fe34	dashboard.delete	2026-09-01 07:12:49.085266+02
cf6e5aec-ce5c-4133-a7a9-08351de85840	ab88e6d6-ed50-47db-af3b-82a187b2fe34	dashboard.approve	2026-09-01 07:12:49.085266+02
ec8bef66-b3fc-45dc-8d40-11c735d31163	ab88e6d6-ed50-47db-af3b-82a187b2fe34	organization.read	2026-09-01 07:12:49.085266+02
d1662064-1f44-4ecb-b5d5-cdffdc0212f1	ab88e6d6-ed50-47db-af3b-82a187b2fe34	organization.create	2026-09-01 07:12:49.085266+02
87243134-5154-4d8f-8b5b-b80f08861e3e	ab88e6d6-ed50-47db-af3b-82a187b2fe34	organization.edit	2026-09-01 07:12:49.085266+02
78552729-699e-4780-bf8d-ca8f07ba42e3	ab88e6d6-ed50-47db-af3b-82a187b2fe34	organization.delete	2026-09-01 07:12:49.085266+02
2e8a1cce-dbcb-40a1-9d04-d46e7c986f7b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	organization.approve	2026-09-01 07:12:49.085266+02
c92a13df-2a12-4ded-9e0f-9c12cb88dcaa	ab88e6d6-ed50-47db-af3b-82a187b2fe34	item.read	2026-09-01 07:12:49.085266+02
365e68f9-753b-4b9e-bf45-ae3153fb2835	ab88e6d6-ed50-47db-af3b-82a187b2fe34	item.create	2026-09-01 07:12:49.085266+02
209974bc-47fc-4e82-8f0f-12d1b08df3a3	ab88e6d6-ed50-47db-af3b-82a187b2fe34	item.edit	2026-09-01 07:12:49.085266+02
606d60c3-bf71-45dd-a16b-3a49d0ceb19d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	item.delete	2026-09-01 07:12:49.085266+02
9abb89fc-c2c7-4fd4-bcdc-e69e5f4d879f	ab88e6d6-ed50-47db-af3b-82a187b2fe34	item.approve	2026-09-01 07:12:49.085266+02
9157e74b-c67b-4be7-a5c7-865d489dc360	ab88e6d6-ed50-47db-af3b-82a187b2fe34	gunnybag.read	2026-09-01 07:12:49.085266+02
73def97d-1886-4381-8310-61a03f012b6a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	gunnybag.create	2026-09-01 07:12:49.085266+02
a0362fa3-48d5-4834-b63f-55eed7af8e52	ab88e6d6-ed50-47db-af3b-82a187b2fe34	gunnybag.edit	2026-09-01 07:12:49.085266+02
e4442021-96a7-4df5-b106-4e7c74ba7f54	ab88e6d6-ed50-47db-af3b-82a187b2fe34	gunnybag.delete	2026-09-01 07:12:49.085266+02
9210ee46-9fac-4599-8778-b212919c6d5a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	gunnybag.approve	2026-09-01 07:12:49.085266+02
a82993d7-8aee-44d1-9c18-4fc402113e98	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier.read	2026-09-01 07:12:49.085266+02
c8dd88d9-5487-4fbb-85d7-096ca10078e7	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier.create	2026-09-01 07:12:49.085266+02
e49d3703-2160-435b-9809-8fdeb9ec607b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier.edit	2026-09-01 07:12:49.085266+02
c9d9978d-bcd2-4586-978d-3392532c86fb	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier.delete	2026-09-01 07:12:49.085266+02
6624c5e5-b659-407f-b099-4fdcfce8ed33	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier.approve	2026-09-01 07:12:49.085266+02
2b68fe83-90a7-46f3-ab70-aad71f8f3e63	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer.read	2026-09-01 07:12:49.085266+02
8a3f3282-b766-4de1-8cac-12bfef41e217	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer.create	2026-09-01 07:12:49.085266+02
ce7c1431-348c-4fe9-bc1a-417ea2471c77	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer.edit	2026-09-01 07:12:49.085266+02
31638f91-8292-43bc-bdc5-a17f9dded8f0	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer.delete	2026-09-01 07:12:49.085266+02
4683f240-51b5-4375-ae78-9fa04c652dac	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer.approve	2026-09-01 07:12:49.085266+02
cf29f8c3-4ae8-4331-82fe-25711290a302	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour.read	2026-09-01 07:12:49.085266+02
736066d0-5871-4449-8ff1-305d7113093f	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour.create	2026-09-01 07:12:49.085266+02
3720ba85-20db-4630-91e3-3ba985ddaec0	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour.edit	2026-09-01 07:12:49.085266+02
c69383a9-29ce-45bf-9fb9-14aac040fe20	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour.delete	2026-09-01 07:12:49.085266+02
04f2fd0d-f8e7-4123-9e66-668619fe7f0a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour.approve	2026-09-01 07:12:49.085266+02
5f763c0e-50c8-48fd-95dc-fdf0bd715e4b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	bagpurchase.read	2026-09-01 07:12:49.085266+02
54cc51b0-76ca-4700-96ea-156354d2eec7	ab88e6d6-ed50-47db-af3b-82a187b2fe34	bagpurchase.create	2026-09-01 07:12:49.085266+02
a8f718b3-ec63-4d24-926c-628546f4fa84	ab88e6d6-ed50-47db-af3b-82a187b2fe34	bagpurchase.edit	2026-09-01 07:12:49.085266+02
d5561b1f-6177-49d8-825c-7fbed3b63414	ab88e6d6-ed50-47db-af3b-82a187b2fe34	bagpurchase.delete	2026-09-01 07:12:49.085266+02
fd9ad30e-e1b3-4298-b7ca-d452f6bc167e	ab88e6d6-ed50-47db-af3b-82a187b2fe34	bagpurchase.approve	2026-09-01 07:12:49.085266+02
5df02a86-8c54-4bba-ac76-f3635781fcf9	ab88e6d6-ed50-47db-af3b-82a187b2fe34	roles.read	2026-09-01 07:12:49.085266+02
0acc4ca3-e6ec-4b49-823d-1b89d7b5ab69	ab88e6d6-ed50-47db-af3b-82a187b2fe34	roles.create	2026-09-01 07:12:49.085266+02
0cb9d5ed-66d7-4720-a6b8-f6e6bae8312f	ab88e6d6-ed50-47db-af3b-82a187b2fe34	roles.edit	2026-09-01 07:12:49.085266+02
cdba9efb-f3b8-4b16-a134-fac541e31b38	ab88e6d6-ed50-47db-af3b-82a187b2fe34	roles.delete	2026-09-01 07:12:49.085266+02
c82651e8-b002-43fe-aca9-9810b3ec9666	ab88e6d6-ed50-47db-af3b-82a187b2fe34	roles.approve	2026-09-01 07:12:49.085266+02
300f2c85-d2aa-48dc-b621-8a1484b7bb7c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	users.read	2026-09-01 07:12:49.085266+02
970b8de7-7a2f-4692-9c79-558ee9979766	ab88e6d6-ed50-47db-af3b-82a187b2fe34	users.create	2026-09-01 07:12:49.085266+02
f2db4437-91b4-4288-9bb3-64af4b84ac17	ab88e6d6-ed50-47db-af3b-82a187b2fe34	users.edit	2026-09-01 07:12:49.085266+02
0c5b8837-c269-4711-8b1d-30192c787262	ab88e6d6-ed50-47db-af3b-82a187b2fe34	users.delete	2026-09-01 07:12:49.085266+02
6fe49679-6738-4200-b0b0-2458cf0145ad	ab88e6d6-ed50-47db-af3b-82a187b2fe34	users.approve	2026-09-01 07:12:49.085266+02
6250f59f-2d0a-40b2-90ca-c5bdba9cb0a4	ab88e6d6-ed50-47db-af3b-82a187b2fe34	user-permission.read	2026-09-01 07:12:49.085266+02
4ba1a1de-8e0c-4c34-835c-109df23fc232	ab88e6d6-ed50-47db-af3b-82a187b2fe34	user-permission.create	2026-09-01 07:12:49.085266+02
05e89d25-ffda-48ca-9e3b-1d365d3fd843	ab88e6d6-ed50-47db-af3b-82a187b2fe34	user-permission.edit	2026-09-01 07:12:49.085266+02
8aca2c9a-2341-4304-bcb9-cbe1186a1449	ab88e6d6-ed50-47db-af3b-82a187b2fe34	user-permission.delete	2026-09-01 07:12:49.085266+02
21923ea4-7a68-424f-8c59-341fb60e1026	ab88e6d6-ed50-47db-af3b-82a187b2fe34	user-permission.approve	2026-09-01 07:12:49.085266+02
427b844e-9f43-422d-8664-b462ee09b122	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branches.read	2026-09-01 07:12:49.085266+02
19dae752-98aa-4c13-a5ef-55d729da354d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branches.create	2026-09-01 07:12:49.085266+02
832b4b91-3637-48fe-b25f-c569a6714565	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branches.edit	2026-09-01 07:12:49.085266+02
f0428418-4f14-4ffb-809f-9f18963a38ae	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branches.delete	2026-09-01 07:12:49.085266+02
0ab5fa7d-bad9-4fdc-8148-964ef13e925a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branches.approve	2026-09-01 07:12:49.085266+02
29fa3f9d-05d5-4cd4-a9df-00caed97755c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branch-master.read	2026-09-01 07:12:49.085266+02
94b33d6b-ab1e-4dc3-bb0e-47b7fc43bb18	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branch-master.create	2026-09-01 07:12:49.085266+02
64183c09-4f41-494a-83ca-a8a80f9d37fd	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branch-master.edit	2026-09-01 07:12:49.085266+02
ea961e58-020e-4e7f-94a3-d6d8811096ba	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branch-master.delete	2026-09-01 07:12:49.085266+02
8406cfc2-95bc-4e64-83b9-cc950fe07838	ab88e6d6-ed50-47db-af3b-82a187b2fe34	branch-master.approve	2026-09-01 07:12:49.085266+02
9e5d4a97-9cf4-4d6c-b013-d1f262e7bbdf	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-order.read	2026-09-01 07:12:49.085266+02
7fec4a0b-2f0a-41d7-b897-c9eb5d96a038	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-order.create	2026-09-01 07:12:49.085266+02
3b25f22e-d7d8-4c6b-9b1b-889ef64d28cc	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-order.edit	2026-09-01 07:12:49.085266+02
45be14c7-3e38-47de-848e-41fcea4d0f9b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-order.delete	2026-09-01 07:12:49.085266+02
cd7a5472-3e65-47c2-b0ab-a5dd3afa5fce	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-order.approve	2026-09-01 07:12:49.085266+02
f4152e8a-f52f-45d6-9d03-b0d28dfc627a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-invoice.read	2026-09-01 07:12:49.085266+02
954dc1ad-9981-4e66-bdda-d7ec74475aae	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-invoice.create	2026-09-01 07:12:49.085266+02
b5000486-29d8-4496-a50e-87c730ca800f	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-invoice.edit	2026-09-01 07:12:49.085266+02
852e45d2-a0f5-4226-88e5-16a4236157df	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-invoice.delete	2026-09-01 07:12:49.085266+02
e395a4e5-e3e6-4170-baf6-407f015b1c87	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-invoice.approve	2026-09-01 07:12:49.085266+02
47cf884f-4e10-4171-b4b7-c6db2fcd12e2	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales.read	2026-09-01 07:12:49.085266+02
9bb3d402-074c-4440-b778-b83270e98d0c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales.create	2026-09-01 07:12:49.085266+02
bd240cd8-414d-4da7-bbe8-b66cfa80914d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales.edit	2026-09-01 07:12:49.085266+02
5eddb178-90c3-44ec-9be0-700455095b37	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales.delete	2026-09-01 07:12:49.085266+02
a719a107-1068-4eb5-b53c-75c1e9c2362b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales.approve	2026-09-01 07:12:49.085266+02
95fd8b41-b79a-4d3e-931e-8257472491cc	ab88e6d6-ed50-47db-af3b-82a187b2fe34	loading-dispatch.read	2026-09-01 07:12:49.085266+02
2f3793cd-dc7d-4e59-8933-7491d7112558	ab88e6d6-ed50-47db-af3b-82a187b2fe34	loading-dispatch.create	2026-09-01 07:12:49.085266+02
24e98597-f233-44b8-a957-982fd5943e41	ab88e6d6-ed50-47db-af3b-82a187b2fe34	loading-dispatch.edit	2026-09-01 07:12:49.085266+02
ca130e80-7121-428d-ae1e-577da5eb0cd6	ab88e6d6-ed50-47db-af3b-82a187b2fe34	loading-dispatch.delete	2026-09-01 07:12:49.085266+02
72083a46-ed37-4f7d-b323-0b3a8245e02c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	loading-dispatch.approve	2026-09-01 07:12:49.085266+02
15b53044-9adb-4202-b367-5ad282d6c61c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-receipt.read	2026-09-01 07:12:49.085266+02
92a4f054-08c3-4414-932b-256d8b9df41a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-receipt.create	2026-09-01 07:12:49.085266+02
fddf8687-98e6-4475-9d09-b2704be53561	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-receipt.edit	2026-09-01 07:12:49.085266+02
8b11e579-ed0b-43a0-ae19-3ce86181ab8e	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-receipt.delete	2026-09-01 07:12:49.085266+02
5933d90a-4aa2-408c-8f1a-d7a2a5353ac7	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-receipt.approve	2026-09-01 07:12:49.085266+02
8f430eac-b6d6-4dfb-9574-ab33142db1b1	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-payment.read	2026-09-01 07:12:49.085266+02
cd5c85ab-95d4-4bbc-9914-dbfc1bf4df93	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-payment.create	2026-09-01 07:12:49.085266+02
52efa565-c8ce-4669-b48a-3ecd242eba88	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-payment.edit	2026-09-01 07:12:49.085266+02
07a95676-65f9-45ca-b4e1-6561e84947c8	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-payment.delete	2026-09-01 07:12:49.085266+02
65be7849-a997-41e4-8c95-1b04fab3f362	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-payment.approve	2026-09-01 07:12:49.085266+02
9bef88d7-f876-4343-9b35-81fcbc3910a8	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance.read	2026-09-01 07:12:49.085266+02
8e333f38-4326-48e7-b6b3-39c1cd5eaf18	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance.create	2026-09-01 07:12:49.085266+02
81133f54-28d7-4ed4-94aa-4771f7854a34	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance.edit	2026-09-01 07:12:49.085266+02
ccb0161b-dcf9-454c-b22e-cbc0b66cb5a2	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance.delete	2026-09-01 07:12:49.085266+02
72c90a4e-b8cc-48dc-8cb8-7e6c26cf721a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance.approve	2026-09-01 07:12:49.085266+02
2274fbef-bd26-49cd-acd2-2c5e4068055a	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-register.read	2026-09-01 07:12:49.085266+02
e3be855c-3c1a-4d23-9a62-e913d6eed054	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-register.create	2026-09-01 07:12:49.085266+02
91467d25-c1db-4e7f-8471-cc8424092bc7	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-register.edit	2026-09-01 07:12:49.085266+02
996e36e9-ff52-4466-ab97-8cadd7eba0a8	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-register.delete	2026-09-01 07:12:49.085266+02
181a8dd2-ad33-4a4b-8ddd-9f0c2b903d72	ab88e6d6-ed50-47db-af3b-82a187b2fe34	purchase-register.approve	2026-09-01 07:12:49.085266+02
03067d00-1ca3-4b37-9ba0-24899d41d115	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales-register.read	2026-09-01 07:12:49.085266+02
7e4c4c2e-11ac-4ffb-b339-c552d2d33f4d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales-register.create	2026-09-01 07:12:49.085266+02
5092e6cb-40be-4155-a8c4-a349bc2b0f9b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales-register.edit	2026-09-01 07:12:49.085266+02
6521e1e2-7c07-4299-9816-d0b1d3c56306	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales-register.delete	2026-09-01 07:12:49.085266+02
03e96555-ac3d-4dfc-8768-cf1afcf5a3f5	ab88e6d6-ed50-47db-af3b-82a187b2fe34	sales-register.approve	2026-09-01 07:12:49.085266+02
73eeb5c3-02c7-4ba3-9209-6dd5af1148e1	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-statement.read	2026-09-01 07:12:49.085266+02
f6f41f21-ea77-44f3-b9c3-348924003c4d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-statement.create	2026-09-01 07:12:49.085266+02
07fc4b07-ce47-4c58-88c0-b1e36e9f875d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-statement.edit	2026-09-01 07:12:49.085266+02
7d02b090-15a6-4ae0-a39d-686039a7a5b6	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-statement.delete	2026-09-01 07:12:49.085266+02
184b2f69-e535-4380-89bc-790bd43f6499	ab88e6d6-ed50-47db-af3b-82a187b2fe34	supplier-statement.approve	2026-09-01 07:12:49.085266+02
670b8049-5f23-456a-ac06-cd889cebad30	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-statement.read	2026-09-01 07:12:49.085266+02
10122e9f-0358-47a0-ad95-5eee57192a30	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-statement.create	2026-09-01 07:12:49.085266+02
fa499a26-e066-438e-93ce-dffde7f0726b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-statement.edit	2026-09-01 07:12:49.085266+02
eca2236a-109b-4953-b8f1-9d52cfafc703	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-statement.delete	2026-09-01 07:12:49.085266+02
983473fb-cbe6-4893-ab1b-0d5e477502b5	ab88e6d6-ed50-47db-af3b-82a187b2fe34	customer-statement.approve	2026-09-01 07:12:49.085266+02
7386ef24-c66b-42f9-a6e6-386a73a11ae6	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance-report.read	2026-09-01 07:12:49.085266+02
243c6bad-05a6-45dc-88fc-411e00fae1ab	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance-report.create	2026-09-01 07:12:49.085266+02
77977a62-49af-4ee2-a993-cedf8e9ae68f	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance-report.edit	2026-09-01 07:12:49.085266+02
f60bd869-6fb1-4acf-a4f6-745795650494	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance-report.delete	2026-09-01 07:12:49.085266+02
8068bed1-38fb-44c7-86aa-ddc419d58825	ab88e6d6-ed50-47db-af3b-82a187b2fe34	labour-attendance-report.approve	2026-09-01 07:12:49.085266+02
31013799-a685-4f3e-8b7b-c6f5f13fe0f5	ab88e6d6-ed50-47db-af3b-82a187b2fe34	pending-dispatch.read	2026-09-01 07:12:49.085266+02
5518b443-7b1a-4708-b9fe-88266635711d	ab88e6d6-ed50-47db-af3b-82a187b2fe34	pending-dispatch.create	2026-09-01 07:12:49.085266+02
f4b75cf1-fd0a-48f3-abe9-e53c0c657523	ab88e6d6-ed50-47db-af3b-82a187b2fe34	pending-dispatch.edit	2026-09-01 07:12:49.085266+02
017be4f5-13d3-4dec-a07d-9480ad2075f1	ab88e6d6-ed50-47db-af3b-82a187b2fe34	pending-dispatch.delete	2026-09-01 07:12:49.085266+02
f20fc80f-9c43-45e3-8426-a970d6721704	ab88e6d6-ed50-47db-af3b-82a187b2fe34	pending-dispatch.approve	2026-09-01 07:12:49.085266+02
4c91eb14-2367-408f-b033-49ff838f8b4c	ab88e6d6-ed50-47db-af3b-82a187b2fe34	outstanding.read	2026-09-01 07:12:49.085266+02
14224081-deba-4cf0-9543-afd4547c6132	ab88e6d6-ed50-47db-af3b-82a187b2fe34	outstanding.create	2026-09-01 07:12:49.085266+02
5095df9d-8919-4806-8622-d939fee8168b	ab88e6d6-ed50-47db-af3b-82a187b2fe34	outstanding.edit	2026-09-01 07:12:49.085266+02
df5b8534-8bfe-40ce-89bb-796e6f44a7b4	ab88e6d6-ed50-47db-af3b-82a187b2fe34	outstanding.delete	2026-09-01 07:12:49.085266+02
f6ca2801-9022-48ab-844a-0c36bbfe27de	ab88e6d6-ed50-47db-af3b-82a187b2fe34	outstanding.approve	2026-09-01 07:12:49.085266+02
fa09a964-0fa1-4572-8540-d831bee83388	b382e018-e246-4860-8a97-4f12f9da35e6	dashboard.read	2026-09-01 08:11:37.901273+02
70ff13d4-69c5-4d96-9f80-abfc4908faee	b382e018-e246-4860-8a97-4f12f9da35e6	dashboard.create	2026-09-01 08:11:37.901273+02
f5eb3959-edda-4dce-9c61-e97b69341899	b382e018-e246-4860-8a97-4f12f9da35e6	dashboard.edit	2026-09-01 08:11:37.901273+02
f5da397d-bb02-49a7-908d-fad77ce46e0b	b382e018-e246-4860-8a97-4f12f9da35e6	dashboard.delete	2026-09-01 08:11:37.901273+02
deb88a00-2f97-4a0d-a12c-3dd16ac03d80	b382e018-e246-4860-8a97-4f12f9da35e6	dashboard.approve	2026-09-01 08:11:37.901273+02
d1dae452-da40-4718-8059-889244694151	b382e018-e246-4860-8a97-4f12f9da35e6	organization.read	2026-09-01 08:11:37.901273+02
8283bf5e-8e72-49f2-8b97-624b5583ee60	b382e018-e246-4860-8a97-4f12f9da35e6	organization.create	2026-09-01 08:11:37.901273+02
2be85b50-9757-4b10-bbbe-1376a44e915e	b382e018-e246-4860-8a97-4f12f9da35e6	organization.edit	2026-09-01 08:11:37.901273+02
d55cb518-b16f-4638-a378-a3fd36ed2da5	b382e018-e246-4860-8a97-4f12f9da35e6	organization.delete	2026-09-01 08:11:37.901273+02
cd772293-30f7-4000-aaee-4f258055344a	b382e018-e246-4860-8a97-4f12f9da35e6	organization.approve	2026-09-01 08:11:37.901273+02
5141956b-bedc-4414-9d8f-4952cc769a93	b382e018-e246-4860-8a97-4f12f9da35e6	item.read	2026-09-01 08:11:37.901273+02
07f6cc91-e06e-4142-8e86-559874781d3e	b382e018-e246-4860-8a97-4f12f9da35e6	item.create	2026-09-01 08:11:37.901273+02
4c2d2a42-b598-4e49-9ab4-0db720070917	b382e018-e246-4860-8a97-4f12f9da35e6	item.edit	2026-09-01 08:11:37.901273+02
6df7e6da-120e-4cf7-b09c-403f1badb9da	b382e018-e246-4860-8a97-4f12f9da35e6	item.delete	2026-09-01 08:11:37.901273+02
a2b98e6d-d7d7-46ee-b3f4-cc4688990bbb	b382e018-e246-4860-8a97-4f12f9da35e6	item.approve	2026-09-01 08:11:37.901273+02
5a144bee-26ef-4f5a-82b3-7f2a4ec0c17d	b382e018-e246-4860-8a97-4f12f9da35e6	gunnybag.read	2026-09-01 08:11:37.901273+02
d4d2f880-8321-4e4a-b7a2-4ddb0a437471	b382e018-e246-4860-8a97-4f12f9da35e6	gunnybag.create	2026-09-01 08:11:37.901273+02
a0d59190-1afc-40dd-bdcb-67e51eb115bc	b382e018-e246-4860-8a97-4f12f9da35e6	gunnybag.edit	2026-09-01 08:11:37.901273+02
be0ffe8f-29a2-4969-a126-623386deb8fc	b382e018-e246-4860-8a97-4f12f9da35e6	gunnybag.delete	2026-09-01 08:11:37.901273+02
e4cb84f3-8cc9-42cb-9fe4-87ca39a763f1	b382e018-e246-4860-8a97-4f12f9da35e6	gunnybag.approve	2026-09-01 08:11:37.901273+02
1ce268bb-71b2-48b3-acc4-6c16fd7ea7f2	b382e018-e246-4860-8a97-4f12f9da35e6	supplier.read	2026-09-01 08:11:37.901273+02
ea413781-b87b-4a7a-9c10-56cf67423849	b382e018-e246-4860-8a97-4f12f9da35e6	supplier.create	2026-09-01 08:11:37.901273+02
57df45c8-02f9-4bd4-bc00-49383b04afa4	b382e018-e246-4860-8a97-4f12f9da35e6	supplier.edit	2026-09-01 08:11:37.901273+02
a198ba9d-23bd-4c8c-b115-5de30448d6fc	b382e018-e246-4860-8a97-4f12f9da35e6	supplier.delete	2026-09-01 08:11:37.901273+02
b97c5057-51be-4f8b-afd5-7ccd2e48ed24	b382e018-e246-4860-8a97-4f12f9da35e6	supplier.approve	2026-09-01 08:11:37.901273+02
9636a85d-b09d-4447-b3c2-f644f39b2b4b	b382e018-e246-4860-8a97-4f12f9da35e6	customer.read	2026-09-01 08:11:37.901273+02
939ca8eb-4d26-4a8f-beff-40b2b067e0e9	b382e018-e246-4860-8a97-4f12f9da35e6	customer.create	2026-09-01 08:11:37.901273+02
5cfff46b-8177-4412-b784-15cc9855fdb0	b382e018-e246-4860-8a97-4f12f9da35e6	customer.edit	2026-09-01 08:11:37.901273+02
0c45b951-38ad-4ea2-bb25-1de0ff2cd048	b382e018-e246-4860-8a97-4f12f9da35e6	customer.delete	2026-09-01 08:11:37.901273+02
a76c32d1-3a44-468c-991b-6bf068b5b74e	b382e018-e246-4860-8a97-4f12f9da35e6	customer.approve	2026-09-01 08:11:37.901273+02
78ef8c63-0b92-46e5-8050-a802c90b6483	b382e018-e246-4860-8a97-4f12f9da35e6	labour.read	2026-09-01 08:11:37.901273+02
eb7b1516-d41b-43b4-89d7-d78839ed5c7a	b382e018-e246-4860-8a97-4f12f9da35e6	labour.create	2026-09-01 08:11:37.901273+02
b25ef057-f16b-4c4e-8023-7b28b3adccac	b382e018-e246-4860-8a97-4f12f9da35e6	labour.edit	2026-09-01 08:11:37.901273+02
445596fd-1084-4bac-9d91-f2f29a1dd15c	b382e018-e246-4860-8a97-4f12f9da35e6	labour.delete	2026-09-01 08:11:37.901273+02
0d298af9-d0fa-4d23-a031-4cd422b2b218	b382e018-e246-4860-8a97-4f12f9da35e6	labour.approve	2026-09-01 08:11:37.901273+02
6689ccb5-6053-4d14-9d7d-f4bd2c3833d4	b382e018-e246-4860-8a97-4f12f9da35e6	bagpurchase.read	2026-09-01 08:11:37.901273+02
be4c488d-9201-40c7-b351-51a9dee59e50	b382e018-e246-4860-8a97-4f12f9da35e6	bagpurchase.create	2026-09-01 08:11:37.901273+02
2ca83fea-8c82-4c6e-9f45-555137bc751f	b382e018-e246-4860-8a97-4f12f9da35e6	bagpurchase.edit	2026-09-01 08:11:37.901273+02
8292811c-ae92-4643-89d3-c141d35ecc83	b382e018-e246-4860-8a97-4f12f9da35e6	bagpurchase.delete	2026-09-01 08:11:37.901273+02
814bbaca-9f34-4cb1-9db4-1d0cf9e764cd	b382e018-e246-4860-8a97-4f12f9da35e6	bagpurchase.approve	2026-09-01 08:11:37.901273+02
6ff3b749-4ca7-4deb-be21-bb2037cc27d7	b382e018-e246-4860-8a97-4f12f9da35e6	roles.read	2026-09-01 08:11:37.901273+02
f0b0b229-15ca-4e85-8a89-1d708756a875	b382e018-e246-4860-8a97-4f12f9da35e6	roles.create	2026-09-01 08:11:37.901273+02
b2f97f4a-0a12-46e3-af1d-c1075f734711	b382e018-e246-4860-8a97-4f12f9da35e6	roles.edit	2026-09-01 08:11:37.901273+02
bb409d78-e4bc-45bf-981e-76ff14fa152a	b382e018-e246-4860-8a97-4f12f9da35e6	roles.delete	2026-09-01 08:11:37.901273+02
377f14bf-5dcc-434e-9c31-d849ace7af91	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.read	2026-09-29 09:25:47.399403+02
67c305ac-b494-4e6e-92d3-a4b5266e5967	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.create	2026-09-29 09:25:47.399403+02
6bc016bc-94b9-4c87-ac18-f9b144eaf149	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.edit	2026-09-29 09:25:47.399403+02
777c283d-56be-46ee-85aa-26307593eed1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.delete	2026-09-29 09:25:47.399403+02
0590ef3a-5806-47cb-80ab-9e0281d381ac	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.approve	2026-09-29 09:25:47.399403+02
c63569e3-91af-4828-877e-2937cc4b6efd	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	dashboard.print	2026-09-29 09:25:47.399403+02
46b0f54f-5755-4360-94f6-9cbeb63628c2	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.read	2026-09-29 09:25:47.399403+02
6843335e-b1a5-4981-a190-67c6cfe23c5d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.create	2026-09-29 09:25:47.399403+02
ac44f7e1-0a5d-41ef-a4b0-6f15d92b0ed9	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.edit	2026-09-29 09:25:47.399403+02
538d55f5-8976-468a-a58a-139898ab94c9	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.delete	2026-09-29 09:25:47.399403+02
201f7859-fca5-438f-9ab7-35adb594bf15	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.approve	2026-09-29 09:25:47.399403+02
22709766-6bda-4a6e-be5c-dba526839084	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	organization.print	2026-09-29 09:25:47.399403+02
c925131c-6ad8-46fa-b08c-b6f5e80beeae	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.read	2026-09-29 09:25:47.399403+02
f0498e7f-6dd3-4249-a65f-9ac95302e197	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.create	2026-09-29 09:25:47.399403+02
2525cc77-065d-4fe8-bb4f-9d38b7506592	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.edit	2026-09-29 09:25:47.399403+02
f13fceaf-f4fe-4c02-a3d8-cead4da64a01	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.delete	2026-09-29 09:25:47.399403+02
e116878a-7a6b-4a3d-a025-d78705a192f1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.approve	2026-09-29 09:25:47.399403+02
00b498b0-f7e9-4576-b88c-f232514a7ce1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	item.print	2026-09-29 09:25:47.399403+02
6d9be487-a573-4da9-afe6-555969aa5754	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.read	2026-09-29 09:25:47.399403+02
6a5b461f-db32-4d34-8dee-10295d4fa14d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.create	2026-09-29 09:25:47.399403+02
b38582aa-1a91-409c-b1ca-488bde5210f5	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.edit	2026-09-29 09:25:47.399403+02
d1950c71-3862-45bc-80de-b67df1945e57	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.delete	2026-09-29 09:25:47.399403+02
671f203b-8435-43d4-bee7-7eda9e649ae1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.approve	2026-09-29 09:25:47.399403+02
8296d1bc-32c6-46e5-88af-0fb482775b9d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	gunnybag.print	2026-09-29 09:25:47.399403+02
8c1a9ce5-34a6-422d-8502-6826893d1de1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.read	2026-09-29 09:25:47.399403+02
6d2666fe-bdfc-4180-bdac-8d40bd65411e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.create	2026-09-29 09:25:47.399403+02
9b9adbe4-0a57-455e-8b15-d12475d1cb43	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.edit	2026-09-29 09:25:47.399403+02
c8b0f98c-6b05-4bb8-ae4a-864f05f35f08	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.delete	2026-09-29 09:25:47.399403+02
ad09bdb8-8088-4c4d-8ee2-3dda5320ca40	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.approve	2026-09-29 09:25:47.399403+02
e33ecdfc-0b8b-4e16-8384-49ae81c8b528	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier.print	2026-09-29 09:25:47.399403+02
96b60c90-0f2a-45c2-8037-27799d97127e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.read	2026-09-29 09:25:47.399403+02
0a1af11d-5c1b-42ea-9782-5c048e9fabd3	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.create	2026-09-29 09:25:47.399403+02
5499badf-eac5-4602-8ee4-e2cc4f5c92c4	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.edit	2026-09-29 09:25:47.399403+02
b4ac8dce-714c-4291-a78c-e2bd01c2eea7	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.delete	2026-09-29 09:25:47.399403+02
807efd59-f70b-40f8-9c07-1ebbbe972f82	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.approve	2026-09-29 09:25:47.399403+02
ab7f7e1d-a3ea-443f-88f3-25fa5bcc711c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer.print	2026-09-29 09:25:47.399403+02
6e6291de-17cb-46c7-8d26-133c726c7e7d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.read	2026-09-29 09:25:47.399403+02
f7e8ce41-4a12-4213-b653-b93c5c52fb66	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.create	2026-09-29 09:25:47.399403+02
3d25c886-ef32-4286-a65b-efa55cfc9852	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.edit	2026-09-29 09:25:47.399403+02
9e759b7c-0abe-4e0a-9d9e-698265262b74	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.delete	2026-09-29 09:25:47.399403+02
ac2caa51-3b53-45f0-8bcc-ba010159da16	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.approve	2026-09-29 09:25:47.399403+02
93655429-2464-4b42-ac5e-2256a702d227	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour.print	2026-09-29 09:25:47.399403+02
a3289f75-e096-466d-a5f7-309d17bb8207	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.read	2026-09-29 09:25:47.399403+02
3d9f9101-e0d9-4fbb-b33c-e19e6d50ac27	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.create	2026-09-29 09:25:47.399403+02
c39e6bd3-b080-4ae4-b394-054836c85f7f	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.edit	2026-09-29 09:25:47.399403+02
6ae9c874-2da0-4a99-9735-8d4de3d28572	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.delete	2026-09-29 09:25:47.399403+02
f6d9e7ca-caeb-4692-ba47-89dd92b99fc7	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.approve	2026-09-29 09:25:47.399403+02
4d78a63d-9274-4a18-a5f7-4de3e402a3bc	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	bagpurchase.print	2026-09-29 09:25:47.399403+02
26c7e8a7-ebd9-45be-9910-370e8c773a7f	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.read	2026-09-29 09:25:47.399403+02
fdbf2b84-334d-4f8f-b139-12e39931db1e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.create	2026-09-29 09:25:47.399403+02
e3c9a4dd-f6ca-415f-a96c-ea82bb1757a2	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.edit	2026-09-29 09:25:47.399403+02
df36be70-b0df-4f65-b519-1e7027f68fbb	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.delete	2026-09-29 09:25:47.399403+02
785a98af-72d3-4d0d-91a6-8054435aa9a7	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.approve	2026-09-29 09:25:47.399403+02
e7e36b3d-dd5b-4274-a555-fdaca93326a3	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	roles.print	2026-09-29 09:25:47.399403+02
95bdec93-53c9-4a28-9fad-14941938ab8a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.read	2026-09-29 09:25:47.399403+02
62f6e5fe-0ef7-4115-8430-85f6b4251a66	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.create	2026-09-29 09:25:47.399403+02
53aeb163-f6c3-496c-93e7-c42bd42d383a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.edit	2026-09-29 09:25:47.399403+02
a3d16f93-dae9-4126-9fcf-e039de0d9a31	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.delete	2026-09-29 09:25:47.399403+02
50e5bcc7-bd9d-4d7d-a280-b0fdaacc8199	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.approve	2026-09-29 09:25:47.399403+02
7fbcc9e9-8efa-49d7-a65b-4bb2a930f005	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	users.print	2026-09-29 09:25:47.399403+02
30e17b5f-6674-4778-90a3-2ffcc354a353	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.read	2026-09-29 09:25:47.399403+02
4ed7e2ee-d54b-4f9c-aaea-12f9e9d69a99	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.create	2026-09-29 09:25:47.399403+02
d881bede-f91d-4972-b0e9-24c6cf01ce81	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.edit	2026-09-29 09:25:47.399403+02
74a071db-3533-4297-8515-f23d25c91290	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.delete	2026-09-29 09:25:47.399403+02
97d77196-7f0a-4a13-a1f5-20d7988bd885	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.approve	2026-09-29 09:25:47.399403+02
697313e5-da49-4fdd-9f11-5f7baaf5627e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	user-permission.print	2026-09-29 09:25:47.399403+02
fea7e489-8e14-49ce-9747-faab4f2bf5e1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.read	2026-09-29 09:25:47.399403+02
3e34a6fb-c501-4256-84f9-3a2bc08e5ada	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.create	2026-09-29 09:25:47.399403+02
820db3a6-8668-43d6-bdb0-1430ad9e1826	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.edit	2026-09-29 09:25:47.399403+02
36394748-23e4-4d73-90bd-f34d8c9fac5a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.delete	2026-09-29 09:25:47.399403+02
e5c46ddc-1b78-4e31-816d-e50c55584982	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.approve	2026-09-29 09:25:47.399403+02
9f04f61b-2d75-41ed-a2a4-76aa92f23e9c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branches.print	2026-09-29 09:25:47.399403+02
e60c6b5c-ccd0-4b3b-a600-2f54807ac94a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.read	2026-09-29 09:25:47.399403+02
40b016aa-a8e2-400c-bb14-1265827313d8	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.create	2026-09-29 09:25:47.399403+02
c41135b8-8dd3-43e6-a5c0-11b9061d5ea9	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.edit	2026-09-29 09:25:47.399403+02
5c9babd4-d9fb-4a42-8d95-eae23cbef196	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.delete	2026-09-29 09:25:47.399403+02
9ab7d29c-de72-4296-9652-87c790e7437d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.approve	2026-09-29 09:25:47.399403+02
028493c0-a18d-46f6-b4e5-ed3945b5b8da	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	branch-master.print	2026-09-29 09:25:47.399403+02
3d438a4c-79b3-4821-b292-68f842024db8	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.read	2026-09-29 09:25:47.399403+02
2b12e57b-03df-4ebf-90bf-f13831d0f3a7	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.create	2026-09-29 09:25:47.399403+02
bcd11723-6bae-451d-880e-b49edec2a23a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.edit	2026-09-29 09:25:47.399403+02
67330fd3-41d3-4716-96f6-3a7a4749be12	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.delete	2026-09-29 09:25:47.399403+02
cde87f4c-2680-4b70-acf3-9fdcc59de4a1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.approve	2026-09-29 09:25:47.399403+02
b8fd30af-5b7d-4694-9253-2871301aef95	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-order.print	2026-09-29 09:25:47.399403+02
e1e4327e-70b7-429d-b181-a81370e506a6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.read	2026-09-29 09:25:47.399403+02
79e59028-3c43-42b1-bc70-85a85aaa1eb5	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.create	2026-09-29 09:25:47.399403+02
93b0f575-d2b4-4c5f-88e3-9ab6dd16f090	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.edit	2026-09-29 09:25:47.399403+02
1a3ca2ec-ec54-4caf-a200-a3657653e4ba	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.delete	2026-09-29 09:25:47.399403+02
bc77d771-9785-4028-8275-992ce10c182c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.approve	2026-09-29 09:25:47.399403+02
191978e4-07a0-4ab4-80e9-f4144818da3d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-invoice.print	2026-09-29 09:25:47.399403+02
2d1ff591-ced4-43b4-a45f-78d70ea82680	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.read	2026-09-29 09:25:47.399403+02
55f95d99-5b9e-4ddf-8479-4ace219f1d26	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.create	2026-09-29 09:25:47.399403+02
a685dc01-0c61-4832-b77e-867f9434517e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.edit	2026-09-29 09:25:47.399403+02
fba599be-d96d-4425-9dee-5333a2a6f388	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.delete	2026-09-29 09:25:47.399403+02
9adbf625-0887-4374-8009-166bf5be1558	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.approve	2026-09-29 09:25:47.399403+02
ac718380-13de-4899-8174-74751adb552a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales.print	2026-09-29 09:25:47.399403+02
9b784ef8-eeea-463c-8e72-8d6469243750	6209c5ed-7735-421a-ad6a-8847a63092ef	bagpurchase.approve	2026-08-28 14:40:10.72672+02
022c36ee-6b8a-439d-bc06-85f3c6cf52be	6209c5ed-7735-421a-ad6a-8847a63092ef	bagpurchase.create	2026-08-28 14:40:10.72672+02
fb058a0b-571e-4f8f-b44c-48b864174934	6209c5ed-7735-421a-ad6a-8847a63092ef	bagpurchase.delete	2026-08-28 14:40:10.72672+02
df44f2cb-62de-4d46-bc0d-77b97e78ae4e	6209c5ed-7735-421a-ad6a-8847a63092ef	bagpurchase.edit	2026-08-28 14:40:10.72672+02
fd02204e-dfa1-4ed4-80ae-eba27d2c89ce	6209c5ed-7735-421a-ad6a-8847a63092ef	bagpurchase.read	2026-08-28 14:40:10.72672+02
ef6ed1f3-1c3e-4470-9970-cc82fa84ce60	6209c5ed-7735-421a-ad6a-8847a63092ef	branch-master.approve	2026-08-28 14:40:10.72672+02
feff80b1-97a9-41e0-93d5-c85dd51b66df	6209c5ed-7735-421a-ad6a-8847a63092ef	branch-master.create	2026-08-28 14:40:10.72672+02
5137ff8f-e0b4-498f-a5f2-ce6bf9e131fe	6209c5ed-7735-421a-ad6a-8847a63092ef	branch-master.delete	2026-08-28 14:40:10.72672+02
678c56fd-2f09-4505-88df-03ba85af88cc	6209c5ed-7735-421a-ad6a-8847a63092ef	branch-master.edit	2026-08-28 14:40:10.72672+02
4efbedfb-7e20-4307-92a1-d85ed2c54bae	6209c5ed-7735-421a-ad6a-8847a63092ef	branch-master.read	2026-08-28 14:40:10.72672+02
d8021398-a3cc-46a7-aa35-cf0980c5e7d9	6209c5ed-7735-421a-ad6a-8847a63092ef	branches.approve	2026-08-28 14:40:10.72672+02
afc706f5-eb80-4402-8b8f-7917d4c418fd	6209c5ed-7735-421a-ad6a-8847a63092ef	branches.create	2026-08-28 14:40:10.72672+02
b705c025-dede-41a3-af2b-3d620778b333	6209c5ed-7735-421a-ad6a-8847a63092ef	branches.delete	2026-08-28 14:40:10.72672+02
8c1e0620-193b-4780-9196-3c7ab29b0a65	6209c5ed-7735-421a-ad6a-8847a63092ef	branches.edit	2026-08-28 14:40:10.72672+02
e8c13475-55e9-4f80-a075-2cfc9dde6051	6209c5ed-7735-421a-ad6a-8847a63092ef	branches.read	2026-08-28 14:40:10.72672+02
0f3968e1-1bfe-4609-921c-bbab950a43f5	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-receipt.approve	2026-08-28 14:40:10.72672+02
72f7bad4-4fc7-4452-bdd4-b5ff3e3f0f6e	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-receipt.create	2026-08-28 14:40:10.72672+02
42726e53-6279-448d-a759-888e5a9959f8	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-receipt.delete	2026-08-28 14:40:10.72672+02
ae8fe998-d13c-463e-816b-65401515da53	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-receipt.edit	2026-08-28 14:40:10.72672+02
3bb5596c-17bd-4f8e-8971-970165b3bdc4	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-receipt.read	2026-08-28 14:40:10.72672+02
b96a5316-bdfb-494e-a0f6-b231fefa3601	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-statement.approve	2026-08-28 14:40:10.72672+02
5fb4cd78-1f35-4718-84f5-3f56f7f087df	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-statement.create	2026-08-28 14:40:10.72672+02
4895aed0-d423-4b37-8f78-6af67a2e542b	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-statement.delete	2026-08-28 14:40:10.72672+02
fe577956-1ad7-41d3-897f-5f800178fa23	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-statement.edit	2026-08-28 14:40:10.72672+02
80863c5d-b820-4695-b689-fc0d9c0201a7	6209c5ed-7735-421a-ad6a-8847a63092ef	customer-statement.read	2026-08-28 14:40:10.72672+02
dd5c0855-39b7-4c05-80a2-85bcfed176c0	6209c5ed-7735-421a-ad6a-8847a63092ef	customer.approve	2026-08-28 14:40:10.72672+02
3d91ac3c-74ee-412b-8d82-ca36c925c09b	6209c5ed-7735-421a-ad6a-8847a63092ef	customer.create	2026-08-28 14:40:10.72672+02
17a7d411-de6c-470f-a949-6f3369410c5e	6209c5ed-7735-421a-ad6a-8847a63092ef	customer.delete	2026-08-28 14:40:10.72672+02
905ff600-b773-4885-950d-8c139d8c6c00	6209c5ed-7735-421a-ad6a-8847a63092ef	customer.edit	2026-08-28 14:40:10.72672+02
a7b2d834-e3b9-4e88-945a-93c52332db57	6209c5ed-7735-421a-ad6a-8847a63092ef	customer.read	2026-08-28 14:40:10.72672+02
160a5212-57c1-4ed8-bcaf-58cbddc97cf8	6209c5ed-7735-421a-ad6a-8847a63092ef	dashboard.approve	2026-08-28 14:40:10.72672+02
9967c4ad-d532-41a5-8f91-e4c72c365ca2	6209c5ed-7735-421a-ad6a-8847a63092ef	dashboard.create	2026-08-28 14:40:10.72672+02
70dfb72e-f62e-4629-a781-849cfa4af6cd	6209c5ed-7735-421a-ad6a-8847a63092ef	dashboard.delete	2026-08-28 14:40:10.72672+02
f13c28d5-8088-4730-b639-56337a2c310c	6209c5ed-7735-421a-ad6a-8847a63092ef	dashboard.edit	2026-08-28 14:40:10.72672+02
4e946074-d594-4b79-8b0c-e850a5edd872	6209c5ed-7735-421a-ad6a-8847a63092ef	dashboard.read	2026-08-28 14:40:10.72672+02
b514cfba-d39f-41c1-923d-8777d0945b8e	6209c5ed-7735-421a-ad6a-8847a63092ef	gunnybag.approve	2026-08-28 14:40:10.72672+02
a422eca6-0662-4454-bb7d-77b4ecd8d6e2	6209c5ed-7735-421a-ad6a-8847a63092ef	gunnybag.create	2026-08-28 14:40:10.72672+02
e748ca3c-b17f-403b-8a0e-a96100a5853b	6209c5ed-7735-421a-ad6a-8847a63092ef	gunnybag.delete	2026-08-28 14:40:10.72672+02
32e66f81-e7ba-4b28-8c7b-febd2ed069a8	6209c5ed-7735-421a-ad6a-8847a63092ef	gunnybag.edit	2026-08-28 14:40:10.72672+02
0c15bc87-4636-4068-bc70-861881e7028f	6209c5ed-7735-421a-ad6a-8847a63092ef	gunnybag.read	2026-08-28 14:40:10.72672+02
3b7463c0-a68a-4e3d-beaf-974270b11410	6209c5ed-7735-421a-ad6a-8847a63092ef	item.approve	2026-08-28 14:40:10.72672+02
e2f3de3c-0cae-4a65-9b52-d00ac679178b	6209c5ed-7735-421a-ad6a-8847a63092ef	item.create	2026-08-28 14:40:10.72672+02
eb5ea6cb-f020-4bfb-b5b4-214e022541fa	6209c5ed-7735-421a-ad6a-8847a63092ef	item.delete	2026-08-28 14:40:10.72672+02
3a2192f8-6979-4b9d-820e-073ef22c87f1	6209c5ed-7735-421a-ad6a-8847a63092ef	item.edit	2026-08-28 14:40:10.72672+02
0fa23480-684c-4dc1-8797-f6dd84a1d971	6209c5ed-7735-421a-ad6a-8847a63092ef	item.read	2026-08-28 14:40:10.72672+02
367de63e-9098-42c4-9cb0-5f47a204f574	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance-report.approve	2026-08-28 14:40:10.72672+02
c2abf9dc-9796-4d6d-ba0e-f27573d4da05	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance-report.create	2026-08-28 14:40:10.72672+02
922149ee-64d2-4f42-af9b-fad88c2cdf5b	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance-report.delete	2026-08-28 14:40:10.72672+02
0e5ffcd2-7529-4017-9f50-be594edc2c52	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance-report.edit	2026-08-28 14:40:10.72672+02
5f08ea69-6ff3-40fa-a556-6d216e59a05e	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance-report.read	2026-08-28 14:40:10.72672+02
c2fedce0-9de5-46f9-9bcf-80ca05f2ed02	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance.approve	2026-08-28 14:40:10.72672+02
4442e9cf-6ee4-4da9-8ec5-0f532a569a4c	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance.create	2026-08-28 14:40:10.72672+02
c20865c2-37c4-4e64-afa2-7158ef9cc3a1	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance.delete	2026-08-28 14:40:10.72672+02
a3305af6-1ab9-4bc7-8ae8-f8218535b35d	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance.edit	2026-08-28 14:40:10.72672+02
532a2ef8-bfab-4dd2-a365-ad6ad852504b	6209c5ed-7735-421a-ad6a-8847a63092ef	labour-attendance.read	2026-08-28 14:40:10.72672+02
3ab4d8ce-5092-443d-8e52-cee98f54e1e0	6209c5ed-7735-421a-ad6a-8847a63092ef	labour.approve	2026-08-28 14:40:10.72672+02
f53b704a-c2d3-4899-85af-3e12a558c5fa	6209c5ed-7735-421a-ad6a-8847a63092ef	labour.create	2026-08-28 14:40:10.72672+02
67142b47-32b8-4914-8f62-bfb54607bf51	6209c5ed-7735-421a-ad6a-8847a63092ef	labour.delete	2026-08-28 14:40:10.72672+02
d4cfda8e-f26e-485f-a816-72b1b62f66d5	6209c5ed-7735-421a-ad6a-8847a63092ef	labour.edit	2026-08-28 14:40:10.72672+02
04a47bdb-6dcc-4fd7-8d90-fcf5a7da112d	6209c5ed-7735-421a-ad6a-8847a63092ef	labour.read	2026-08-28 14:40:10.72672+02
8ac3fdd7-8449-4a09-82b6-ac6896d1618e	6209c5ed-7735-421a-ad6a-8847a63092ef	loading-dispatch.approve	2026-08-28 14:40:10.72672+02
2bb7df60-773d-45cd-9836-8088f94a7e1b	6209c5ed-7735-421a-ad6a-8847a63092ef	loading-dispatch.create	2026-08-28 14:40:10.72672+02
ad526aa7-4edb-4233-81a4-6c27b3808fc0	6209c5ed-7735-421a-ad6a-8847a63092ef	loading-dispatch.delete	2026-08-28 14:40:10.72672+02
79eb5001-568c-42f1-ae81-d861e43b7c39	6209c5ed-7735-421a-ad6a-8847a63092ef	loading-dispatch.edit	2026-08-28 14:40:10.72672+02
aaff3c49-77e3-4a43-87c4-2fa507d29ae5	6209c5ed-7735-421a-ad6a-8847a63092ef	loading-dispatch.read	2026-08-28 14:40:10.72672+02
86c5ebf3-5be7-44f4-81e2-af080b47ee80	6209c5ed-7735-421a-ad6a-8847a63092ef	organization.approve	2026-08-28 14:40:10.72672+02
7ddf4d99-5129-46b6-9228-a7325054f58d	6209c5ed-7735-421a-ad6a-8847a63092ef	organization.create	2026-08-28 14:40:10.72672+02
32aa4ecf-1585-4622-a4f8-05c42cedbbb5	6209c5ed-7735-421a-ad6a-8847a63092ef	organization.delete	2026-08-28 14:40:10.72672+02
56f83e14-29f8-45cd-9108-a98ed06d5898	6209c5ed-7735-421a-ad6a-8847a63092ef	organization.edit	2026-08-28 14:40:10.72672+02
1a30c9d3-2793-4d60-8633-0fd8e336e520	6209c5ed-7735-421a-ad6a-8847a63092ef	organization.read	2026-08-28 14:40:10.72672+02
916d60cd-2292-496c-a5ad-ee4859bfd5eb	6209c5ed-7735-421a-ad6a-8847a63092ef	outstanding.approve	2026-08-28 14:40:10.72672+02
99de05a1-d5bf-4aba-a709-f1fc16ccc3c8	6209c5ed-7735-421a-ad6a-8847a63092ef	outstanding.create	2026-08-28 14:40:10.72672+02
b8c46a43-64d3-481a-9b98-01c6907c264c	6209c5ed-7735-421a-ad6a-8847a63092ef	outstanding.delete	2026-08-28 14:40:10.72672+02
794384f8-20c5-4132-8d5a-206018692a34	6209c5ed-7735-421a-ad6a-8847a63092ef	outstanding.edit	2026-08-28 14:40:10.72672+02
4aee9f63-c13e-44e4-8466-866ec5a4ee02	6209c5ed-7735-421a-ad6a-8847a63092ef	outstanding.read	2026-08-28 14:40:10.72672+02
a2cf288a-608c-4e81-b2e7-f36f3d6835a3	6209c5ed-7735-421a-ad6a-8847a63092ef	pending-dispatch.approve	2026-08-28 14:40:10.72672+02
463bb892-871e-4c6f-944f-49a96c80a2b8	6209c5ed-7735-421a-ad6a-8847a63092ef	pending-dispatch.create	2026-08-28 14:40:10.72672+02
accb4822-00ac-40bf-a735-59d37f559d21	6209c5ed-7735-421a-ad6a-8847a63092ef	pending-dispatch.delete	2026-08-28 14:40:10.72672+02
d17a2458-a7bc-4a7a-958c-e16ed3d0d492	6209c5ed-7735-421a-ad6a-8847a63092ef	pending-dispatch.edit	2026-08-28 14:40:10.72672+02
991b2fab-312a-46c8-b498-9cd0090ea585	6209c5ed-7735-421a-ad6a-8847a63092ef	pending-dispatch.read	2026-08-28 14:40:10.72672+02
ade4db4b-a22e-439a-987d-b364f1703754	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-invoice.approve	2026-08-28 14:40:10.72672+02
4695eac2-4975-4dc7-8f8a-c423fa22e44a	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-invoice.create	2026-08-28 14:40:10.72672+02
aa31a0cf-b1a9-4013-ade9-c52727f2595f	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-invoice.delete	2026-08-28 14:40:10.72672+02
2ab0fc3b-3b47-4166-b1de-b82d1936b02d	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-invoice.edit	2026-08-28 14:40:10.72672+02
f9f972e8-7aee-4f02-86d4-db8ff0cbe2de	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-invoice.read	2026-08-28 14:40:10.72672+02
f1c0938d-2e86-487e-8610-4c9f2f7dbb54	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-order.approve	2026-08-28 14:40:10.72672+02
586bbeec-d0c5-450f-a85e-a85140fd3f4f	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-order.create	2026-08-28 14:40:10.72672+02
d3fa28bc-1cf1-4a32-822b-ff59b90ec680	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-order.delete	2026-08-28 14:40:10.72672+02
517db112-dec4-4e71-b9bb-a7ca8ddb5d1d	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-order.edit	2026-08-28 14:40:10.72672+02
0172cdbf-04ec-4480-9045-4fbc356026ed	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-order.read	2026-08-28 14:40:10.72672+02
cc881f0a-67e8-4ab5-934a-0e2ac25404be	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-register.approve	2026-08-28 14:40:10.72672+02
7a2076d2-efc7-4cf9-91fd-32faf7c8cef9	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-register.create	2026-08-28 14:40:10.72672+02
1e474861-6648-45cc-984c-2f1c06ce0f5d	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-register.delete	2026-08-28 14:40:10.72672+02
fe1d78c1-1dd2-4b24-8e6b-c51b2a36a5a7	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-register.edit	2026-08-28 14:40:10.72672+02
541685a7-a6c2-4fd3-b514-2fd509b22e07	6209c5ed-7735-421a-ad6a-8847a63092ef	purchase-register.read	2026-08-28 14:40:10.72672+02
acc7a110-fc92-48f7-a93a-86f4993f18cb	6209c5ed-7735-421a-ad6a-8847a63092ef	roles.approve	2026-08-28 14:40:10.72672+02
0aedef43-c103-4d5c-8e27-4fc5081a27eb	6209c5ed-7735-421a-ad6a-8847a63092ef	roles.create	2026-08-28 14:40:10.72672+02
d4743e3e-fe11-4ba0-9b59-371ddc8c5db2	6209c5ed-7735-421a-ad6a-8847a63092ef	roles.delete	2026-08-28 14:40:10.72672+02
cc355da4-7693-4c33-b695-232a46f1b731	6209c5ed-7735-421a-ad6a-8847a63092ef	roles.edit	2026-08-28 14:40:10.72672+02
b999fd77-2a5d-44fd-881a-a73eb6785af0	6209c5ed-7735-421a-ad6a-8847a63092ef	roles.read	2026-08-28 14:40:10.72672+02
7c1e76b2-68fb-4546-bf9b-48a267361a04	6209c5ed-7735-421a-ad6a-8847a63092ef	sales-register.approve	2026-08-28 14:40:10.72672+02
8e36f2aa-5f89-4ff3-b4c7-4e2c29a25007	6209c5ed-7735-421a-ad6a-8847a63092ef	sales-register.create	2026-08-28 14:40:10.72672+02
97b3c07b-eb8b-48f4-84e8-191eb053b659	6209c5ed-7735-421a-ad6a-8847a63092ef	sales-register.delete	2026-08-28 14:40:10.72672+02
756a1e9e-0d76-4f01-a438-c659e63f07d4	6209c5ed-7735-421a-ad6a-8847a63092ef	sales-register.edit	2026-08-28 14:40:10.72672+02
3e8aafbc-2aba-4b68-b8b4-e5f17e3923ef	6209c5ed-7735-421a-ad6a-8847a63092ef	sales-register.read	2026-08-28 14:40:10.72672+02
4a1ddd23-a857-4d06-9f8b-1cb4b5164f89	6209c5ed-7735-421a-ad6a-8847a63092ef	sales.approve	2026-08-28 14:40:10.72672+02
8a9404e0-cbe0-4ba9-8ec7-819c62629ee9	6209c5ed-7735-421a-ad6a-8847a63092ef	sales.create	2026-08-28 14:40:10.72672+02
a1dfd508-1ae6-4744-b31b-b79587667bd2	6209c5ed-7735-421a-ad6a-8847a63092ef	sales.delete	2026-08-28 14:40:10.72672+02
d8dcfed0-7837-49aa-9f63-ff489211ac2b	6209c5ed-7735-421a-ad6a-8847a63092ef	sales.edit	2026-08-28 14:40:10.72672+02
628f1096-6306-4496-a0c3-863c2881787c	6209c5ed-7735-421a-ad6a-8847a63092ef	sales.read	2026-08-28 14:40:10.72672+02
f3772d3c-5a8f-4a41-9f2c-b2711f958aff	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-payment.approve	2026-08-28 14:40:10.72672+02
a43c6469-e866-499b-854f-b30e82e7fca1	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-payment.create	2026-08-28 14:40:10.72672+02
4bb9a102-0a30-4aea-bb32-47acefa7b2f7	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-payment.delete	2026-08-28 14:40:10.72672+02
1f3e32f8-ebd3-4efe-bd7c-78ace35ac665	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-payment.edit	2026-08-28 14:40:10.72672+02
a8e4fdac-79f4-4e89-b392-c0376364b0b2	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-payment.read	2026-08-28 14:40:10.72672+02
a4b866a8-0094-4e8f-8d93-5be1eab52788	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-statement.approve	2026-08-28 14:40:10.72672+02
49f3b27d-8113-4317-8304-014b9f75a8ec	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-statement.create	2026-08-28 14:40:10.72672+02
287f9aea-8227-4cdb-af17-f324f3ce86f3	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-statement.delete	2026-08-28 14:40:10.72672+02
291cf6e2-c958-416d-b1ee-23cf3486a81c	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-statement.edit	2026-08-28 14:40:10.72672+02
3fd232bd-c855-420c-a87a-ee037e7a246f	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier-statement.read	2026-08-28 14:40:10.72672+02
09a07ed1-3579-4d89-ac9c-24b03cacab37	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier.approve	2026-08-28 14:40:10.72672+02
4b3055e6-287c-426b-ba89-c41b5abba3c7	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier.create	2026-08-28 14:40:10.72672+02
bf7e51ff-d21a-4ad6-9f73-34d62d33c9ed	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier.delete	2026-08-28 14:40:10.72672+02
b7d91e3c-5dae-4725-bf44-ff1ca0819d0f	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier.edit	2026-08-28 14:40:10.72672+02
9ab625ac-3da7-4365-8d41-7a59bb91f0b5	6209c5ed-7735-421a-ad6a-8847a63092ef	supplier.read	2026-08-28 14:40:10.72672+02
6ddb1050-edba-4e4c-a040-bf13ec2b5aca	6209c5ed-7735-421a-ad6a-8847a63092ef	user-permission.approve	2026-08-28 14:40:10.72672+02
80960775-e25e-425f-887c-e155a8e7de83	6209c5ed-7735-421a-ad6a-8847a63092ef	user-permission.create	2026-08-28 14:40:10.72672+02
9a557360-a8e2-4f38-b92a-b89ca353b70e	6209c5ed-7735-421a-ad6a-8847a63092ef	user-permission.delete	2026-08-28 14:40:10.72672+02
48b0deb0-6613-4c3d-a852-9a0cebff8ac9	6209c5ed-7735-421a-ad6a-8847a63092ef	user-permission.edit	2026-08-28 14:40:10.72672+02
1b4480ef-c9aa-4940-a82d-2e6f3bbf60bc	6209c5ed-7735-421a-ad6a-8847a63092ef	user-permission.read	2026-08-28 14:40:10.72672+02
90889b64-fa4b-448f-b677-0dc4631f14e7	6209c5ed-7735-421a-ad6a-8847a63092ef	users.approve	2026-08-28 14:40:10.72672+02
f6b5c906-d589-42d3-a145-90584562bf93	6209c5ed-7735-421a-ad6a-8847a63092ef	users.create	2026-08-28 14:40:10.72672+02
624cca21-2ff1-49a2-9cce-fb6822871671	6209c5ed-7735-421a-ad6a-8847a63092ef	users.delete	2026-08-28 14:40:10.72672+02
5d6f4869-1b1a-4f29-a7b3-42dfdde283ef	6209c5ed-7735-421a-ad6a-8847a63092ef	users.edit	2026-08-28 14:40:10.72672+02
33cb3a3c-f6fe-41d4-a368-900b0441d12e	6209c5ed-7735-421a-ad6a-8847a63092ef	users.read	2026-08-28 14:40:10.72672+02
6c95301a-5140-4ad0-bf20-712a9130a329	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.read	2026-09-29 09:25:47.399403+02
af1d12de-dcaf-46e5-a4eb-2224d57f16cf	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.create	2026-09-29 09:25:47.399403+02
5dbe74cf-33c3-4082-8c69-0a054a3cfc0b	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.edit	2026-09-29 09:25:47.399403+02
4c1e621e-0d4a-4342-835b-8435a94d850d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.delete	2026-09-29 09:25:47.399403+02
bc346111-e366-4a7b-92f1-b7316193e5a6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.approve	2026-09-29 09:25:47.399403+02
08868537-c9c6-481d-aea0-456615e5af17	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	loading-dispatch.print	2026-09-29 09:25:47.399403+02
7fb848f2-440e-4087-a1c8-0d848375913a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.read	2026-09-29 09:25:47.399403+02
2caecc0f-3a8c-4701-98ca-b58c150910c1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.create	2026-09-29 09:25:47.399403+02
fab642de-2ccd-4712-a940-9a488c0c72ac	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.edit	2026-09-29 09:25:47.399403+02
ca94dbde-f704-4472-90a1-ff2b57335135	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.delete	2026-09-29 09:25:47.399403+02
af5dd708-1288-4de3-965a-5360d548136d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.approve	2026-09-29 09:25:47.399403+02
fe587db9-d45a-4476-b7e3-0096925fc071	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-receipt.print	2026-09-29 09:25:47.399403+02
53e90750-75ba-4881-a0b3-dafbfe90ac0d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.read	2026-09-29 09:25:47.399403+02
644fffc9-a920-4525-b736-abf310a29fae	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.create	2026-09-29 09:25:47.399403+02
ae54e3c9-4508-4d4d-a038-8d852b4fcc01	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.edit	2026-09-29 09:25:47.399403+02
4b8ae589-d96d-448c-9181-b4dd2d8a452c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.delete	2026-09-29 09:25:47.399403+02
6c2663b3-a807-4463-905d-afb0dc65fddb	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.approve	2026-09-29 09:25:47.399403+02
1d0d4e1c-a554-49f0-b8c7-d917a8000b8c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-payment.print	2026-09-29 09:25:47.399403+02
afe2c42e-7837-4f38-9807-c1bfaf367d26	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.read	2026-09-29 09:25:47.399403+02
7023327a-9a95-4bbe-8a34-0f5a48e50d30	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.create	2026-09-29 09:25:47.399403+02
b56c746f-7659-48c9-a46c-cc75f20c6cf6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.edit	2026-09-29 09:25:47.399403+02
81a46cad-d7df-45f9-8005-ad61f2c02169	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.delete	2026-09-29 09:25:47.399403+02
1786f968-d04c-452c-8bf2-c03739611adc	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.approve	2026-09-29 09:25:47.399403+02
0f3315fa-b094-4a73-87b0-99cdcfbb1952	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance.print	2026-09-29 09:25:47.399403+02
1390c995-f3d8-4ce5-9722-e12d3a35e54e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.read	2026-09-29 09:25:47.399403+02
b1fc3ef9-9609-48c6-a570-3e8b15d08a9f	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.create	2026-09-29 09:25:47.399403+02
d0508d81-46e8-457b-afa5-9e4bee993968	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.edit	2026-09-29 09:25:47.399403+02
ac0f0b75-2a16-4021-8ad4-931869f69836	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.delete	2026-09-29 09:25:47.399403+02
69de8ac5-8dd9-40ad-995a-de3da6c5d081	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.approve	2026-09-29 09:25:47.399403+02
5aa86e91-9822-4a14-8628-3b8aa19ed2f6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	cash-bank-expense.print	2026-09-29 09:25:47.399403+02
0a1145de-ffa3-453f-bc21-879e2b90565e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.read	2026-09-29 09:25:47.399403+02
fd925308-ece2-4ea4-91fb-a4fe5baa5aaf	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.create	2026-09-29 09:25:47.399403+02
258e826f-a140-4e6a-979b-370f4d9a51a8	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.edit	2026-09-29 09:25:47.399403+02
695e35f7-de4c-468d-811e-e061486107d4	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.delete	2026-09-29 09:25:47.399403+02
e75a9f38-81b3-4b78-9069-580595d326f1	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.approve	2026-09-29 09:25:47.399403+02
60827e79-a76d-4dde-9e19-5400342d155e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	purchase-register.print	2026-09-29 09:25:47.399403+02
cc2a236b-cbbd-4def-a5a5-ffef3aeffc14	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.read	2026-09-29 09:25:47.399403+02
c39edf1f-d9e5-49ea-8106-237afee7600f	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.create	2026-09-29 09:25:47.399403+02
f7565bbc-eb54-4ea3-adb4-b03b672453fa	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.edit	2026-09-29 09:25:47.399403+02
36917ed6-6edc-4bd0-93bd-d99e1fe48b85	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.delete	2026-09-29 09:25:47.399403+02
5bb9812e-2330-4888-9d36-b596056f7651	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.approve	2026-09-29 09:25:47.399403+02
74ab899b-e6de-4959-a684-60d10b84bb24	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	sales-register.print	2026-09-29 09:25:47.399403+02
c0287379-2cb9-4906-ab93-e78c3efc833a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.read	2026-09-29 09:25:47.399403+02
f60bbd6b-6463-4e1c-a3c9-9392df670bb6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.create	2026-09-29 09:25:47.399403+02
e4e74d90-3a87-4089-8c4a-536e2341a68e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.edit	2026-09-29 09:25:47.399403+02
5113a0ff-9931-46d5-883a-6c32084e9513	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.delete	2026-09-29 09:25:47.399403+02
bdbd3a87-1811-4c1f-9641-596bfcb83cf3	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.approve	2026-09-29 09:25:47.399403+02
60b5069f-4efb-4590-b7f1-3af7558d1546	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	supplier-statement.print	2026-09-29 09:25:47.399403+02
0d6cf9aa-2dcf-42c6-86ed-ad361092043a	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.read	2026-09-29 09:25:47.399403+02
9f59c4c8-e938-4155-a6b5-eec5a0424e47	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.create	2026-09-29 09:25:47.399403+02
08b36302-f71e-4d47-a3b3-06b5c541e800	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.edit	2026-09-29 09:25:47.399403+02
fc00b3b0-8c9b-474e-936d-fd311ce26f82	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.delete	2026-09-29 09:25:47.399403+02
395a2643-5459-4b8d-a903-1c2a0dc6136f	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.approve	2026-09-29 09:25:47.399403+02
eaa77265-c863-4db9-a453-1fd3e02145cd	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	customer-statement.print	2026-09-29 09:25:47.399403+02
a70b776b-d5c4-4ef8-9fd7-61c76faa9b2d	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.read	2026-09-29 09:25:47.399403+02
8fbed969-de66-4a2c-ba59-2ea26f8d5d26	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.create	2026-09-29 09:25:47.399403+02
b1a6e3f9-2a46-4461-8d61-75c87cd3414e	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.edit	2026-09-29 09:25:47.399403+02
19a294d9-84ab-4512-8df3-bbb1f2405216	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.delete	2026-09-29 09:25:47.399403+02
11918200-667b-4e35-a89c-d55d35e24d72	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.approve	2026-09-29 09:25:47.399403+02
6ccc30cb-fe00-4bd5-b61a-b44073ab22b4	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	labour-attendance-report.print	2026-09-29 09:25:47.399403+02
e40f2fcb-ba6a-4138-a07c-3da5b8a4887c	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.read	2026-09-29 09:25:47.399403+02
e51d9963-c079-46f5-ac0b-d3171172fe0b	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.create	2026-09-29 09:25:47.399403+02
5fca692f-9f5c-47bc-a40d-45135c565ddc	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.edit	2026-09-29 09:25:47.399403+02
ae44c0e6-e949-4ee7-ae98-7baa3e86aa23	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.delete	2026-09-29 09:25:47.399403+02
e8402e03-65ac-4336-89fd-657b3d5f7786	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.approve	2026-09-29 09:25:47.399403+02
2d299ce0-b1bd-49e9-8b01-d84e220dd173	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	pending-dispatch.print	2026-09-29 09:25:47.399403+02
b996bf01-a191-4506-833f-dcfef8740f96	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.read	2026-09-29 09:25:47.399403+02
050bb7af-fc96-40ee-ad33-392ace35eeb8	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.create	2026-09-29 09:25:47.399403+02
b1819912-547f-4025-854e-064d23006316	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.edit	2026-09-29 09:25:47.399403+02
d8d9d693-a08d-456a-b58e-21d3a5f1fe5b	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.delete	2026-09-29 09:25:47.399403+02
4eb0d1d1-dc10-4dda-acb5-956a36dd4732	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.approve	2026-09-29 09:25:47.399403+02
38459f09-54af-4553-8d19-81aacd8737a9	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	profit-loss.print	2026-09-29 09:25:47.399403+02
fab065e9-226b-4b48-943c-a0e58cc183af	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.read	2026-09-29 09:25:47.399403+02
cd3c5155-81f3-48de-bf3e-ea5196ac16e6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.create	2026-09-29 09:25:47.399403+02
6fe9a6c1-1abb-4bbd-a1d3-d7fa87ae8fa6	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.edit	2026-09-29 09:25:47.399403+02
8d21fadf-e0b9-4347-9ac6-a5d480b3b0c0	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.delete	2026-09-29 09:25:47.399403+02
5499535b-03f9-41a4-81e6-440360f04048	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.approve	2026-09-29 09:25:47.399403+02
6c86599a-9dfd-45f4-8008-10c4cc7d9599	e92fb51f-dee6-4b4b-ab19-e232ce9e8075	outstanding.print	2026-09-29 09:25:47.399403+02
35b674d3-7a0e-4b9b-af80-cfeb352f52db	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.create	2026-09-29 12:32:21.525545+02
8dd45d94-38ce-450a-85c4-4a25459ed13a	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.delete	2026-09-29 12:32:21.525545+02
86356373-f161-43a7-ab47-d097ec2c9dca	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.create	2026-09-29 12:32:21.525545+02
f36cc046-ad9a-468f-81ae-7fb69a917452	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.delete	2026-09-29 12:32:21.525545+02
250c0455-f239-4ce4-94b8-8d028be0d5cb	06b64a50-60d0-48c1-a502-981fcdba184b	branches.approve	2026-09-29 12:32:21.525545+02
0767d4fb-a92e-4c8e-b7d0-380a75f37205	06b64a50-60d0-48c1-a502-981fcdba184b	branches.create	2026-09-29 12:32:21.525545+02
3ceaa620-4208-4410-a5ab-87769f421c46	06b64a50-60d0-48c1-a502-981fcdba184b	branches.delete	2026-09-29 12:32:21.525545+02
3bbfeb25-e525-4115-9e27-498d2d0495d0	06b64a50-60d0-48c1-a502-981fcdba184b	branches.print	2026-09-29 12:32:21.525545+02
94eb41c2-1f67-41f1-9a6f-7811c9d24c9a	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.approve	2026-09-29 12:32:21.525545+02
d37bd4ac-a383-4923-b9e0-0946ca96ed1d	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.create	2026-09-29 12:32:21.525545+02
08bf1c90-b6fa-448f-855d-300360a8dbfa	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.delete	2026-09-29 12:32:21.525545+02
29500b5f-e154-4603-a138-eff856c02baa	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.print	2026-09-29 12:32:21.525545+02
f8fa8406-2486-4ddd-ae2f-fc1f55fe197b	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.create	2026-09-29 12:32:21.525545+02
a4057ec1-414b-4daa-8134-5d49f17a408e	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.delete	2026-09-29 12:32:21.525545+02
01f123e4-c791-480d-96b1-758517e261da	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.approve	2026-09-29 12:32:21.525545+02
2fdfc3cb-f729-4f65-9c04-e82edcb8103f	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.create	2026-09-29 12:32:21.525545+02
9871ee5b-28ff-4728-a78b-ee394b7e14ae	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.delete	2026-09-29 12:32:21.525545+02
ea0b6013-8b76-41a7-80dd-4d642b976fd3	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.print	2026-09-29 12:32:21.525545+02
9265c737-0fbf-4f99-abfe-585387a7691d	06b64a50-60d0-48c1-a502-981fcdba184b	customer.create	2026-09-29 12:32:21.525545+02
eb2e545a-006c-49fa-8c1c-eabca8c90e42	06b64a50-60d0-48c1-a502-981fcdba184b	customer.delete	2026-09-29 12:32:21.525545+02
137fe532-d86e-4e67-8415-8de4c4788e0e	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.create	2026-09-29 12:32:21.525545+02
efc1ddf1-212a-4b50-ad1e-bbc06b3998f7	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.delete	2026-09-29 12:32:21.525545+02
5b2e3769-197f-4210-9ad4-97125a504f52	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.create	2026-09-29 12:32:21.525545+02
3eed7982-37ef-49ec-ad94-f7bd6f4cd301	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.delete	2026-09-29 12:32:21.525545+02
e41238c9-3151-4843-8e0c-9071885e9203	06b64a50-60d0-48c1-a502-981fcdba184b	item.create	2026-09-29 12:32:21.525545+02
a257a6cb-2d6c-44a2-a943-cec9127bcd82	06b64a50-60d0-48c1-a502-981fcdba184b	item.delete	2026-09-29 12:32:21.525545+02
09790096-0dab-4965-a1d6-a677e8921317	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.approve	2026-09-29 12:32:21.525545+02
b3d8054c-97a8-4bbb-9b9e-43964fe1ceb9	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.create	2026-09-29 12:32:21.525545+02
bae583ad-0f18-4e13-9b7a-b2aaac19d5bf	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.delete	2026-09-29 12:32:21.525545+02
046a9caa-9591-45c6-af3f-160cc6d53506	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.print	2026-09-29 12:32:21.525545+02
a122bb78-3ea7-4f06-b82c-12adea470d97	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.approve	2026-09-29 12:32:21.525545+02
e0ed99cd-73c7-4ce7-a5a7-461dace6bf0e	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.create	2026-09-29 12:32:21.525545+02
24c9d7e1-8e90-4300-bf66-e42699bd7ca3	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.delete	2026-09-29 12:32:21.525545+02
7a4dfe0f-15bf-4ed0-a61a-52c50fee1836	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.print	2026-09-29 12:32:21.525545+02
f65573e9-ed12-4717-864c-298c14b969cf	06b64a50-60d0-48c1-a502-981fcdba184b	labour.create	2026-09-29 12:32:21.525545+02
602a3cae-a368-492c-a73c-2fa7dd00f719	06b64a50-60d0-48c1-a502-981fcdba184b	labour.delete	2026-09-29 12:32:21.525545+02
49d6c755-19f0-4a25-bdec-1fb58185b57c	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.create	2026-09-29 12:32:21.525545+02
de6e9986-1fa8-4820-a8d0-27448cf0d3e2	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.delete	2026-09-29 12:32:21.525545+02
135d3f24-388e-4dfe-aea5-422c37a61961	06b64a50-60d0-48c1-a502-981fcdba184b	organization.create	2026-09-29 12:32:21.525545+02
0cc511a7-8c22-463d-ab6a-7be077658e9a	06b64a50-60d0-48c1-a502-981fcdba184b	organization.delete	2026-09-29 12:32:21.525545+02
6186b546-f97e-4eee-9aea-356cd5b7c499	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.approve	2026-09-29 12:32:21.525545+02
e65e45a7-59e6-46ca-bfe2-e534eff955cb	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.create	2026-09-29 12:32:21.525545+02
59b7ba4c-d0b4-4ae6-a544-5adc9f972f98	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.delete	2026-09-29 12:32:21.525545+02
5b57d97a-d3a2-4cdb-bfa4-bbca134dd53c	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.print	2026-09-29 12:32:21.525545+02
360ec9bc-f70a-46a1-a25f-fb8810613393	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.approve	2026-09-29 12:32:21.525545+02
e0b6bbd0-edaf-431f-9e5c-848869ce6ebe	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.create	2026-09-29 12:32:21.525545+02
1393fee1-2964-4223-87fd-94778205f4d3	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.delete	2026-09-29 12:32:21.525545+02
17123175-1d93-4151-a8bc-d2f2c5f4a7d1	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.print	2026-09-29 12:32:21.525545+02
f7e464cc-2f75-4f6d-bddd-61d51eacb6f8	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.approve	2026-09-29 12:32:21.525545+02
2a8b562b-d2c3-4d71-893e-6571d0c31aa6	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.create	2026-09-29 12:32:21.525545+02
a357c51c-6cd2-41f0-8fa6-21f30dbecdbb	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.delete	2026-09-29 12:32:21.525545+02
2da06f05-4a52-4ff9-b3d7-b6b7dc8e753a	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.print	2026-09-29 12:32:21.525545+02
b4051f24-4f34-4d07-bd9d-fdf6e7c26f44	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.create	2026-09-29 12:32:21.525545+02
920a7048-91d7-44f7-bcf1-418c1b731b0a	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.delete	2026-09-29 12:32:21.525545+02
bf34c6d3-7423-4136-abf4-e1b6141acf42	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.create	2026-09-29 12:32:21.525545+02
03ac4c64-8cfb-4479-89e8-77fbbf8afdb0	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.delete	2026-09-29 12:32:21.525545+02
8a124ca9-c8a2-4c10-b8ad-2b9001baf3eb	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.approve	2026-09-29 12:32:21.525545+02
f62bf2d8-9949-4c17-bf64-94e8d618a262	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.create	2026-09-29 12:32:21.525545+02
a7e373b2-a4e6-4836-b90d-ffd96c8233ba	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.delete	2026-09-29 12:32:21.525545+02
414316ee-8e57-47e2-8c61-72e1874e0970	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.print	2026-09-29 12:32:21.525545+02
9b6d343d-8213-418d-8ac6-9a137e2d16e5	06b64a50-60d0-48c1-a502-981fcdba184b	roles.create	2026-09-29 12:32:21.525545+02
1f9e63ca-ce3f-4ba7-a87b-3a5c91a0b180	06b64a50-60d0-48c1-a502-981fcdba184b	roles.delete	2026-09-29 12:32:21.525545+02
92585593-1744-41c8-9316-ea9eeea0cc29	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.approve	2026-09-29 12:32:21.525545+02
260912fa-27b3-44c0-9240-9de87241b8e1	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.create	2026-09-29 12:32:21.525545+02
af071a5d-03f6-45ab-9b74-3d7a7554d695	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.delete	2026-09-29 12:32:21.525545+02
d2bf7a06-305a-4a95-9f79-669db14557ba	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.print	2026-09-29 12:32:21.525545+02
585be54a-ad0b-43c0-a66d-536f332911ad	06b64a50-60d0-48c1-a502-981fcdba184b	sales.create	2026-09-29 12:32:21.525545+02
09ca4667-3c5f-45de-952d-b151b77ee231	06b64a50-60d0-48c1-a502-981fcdba184b	sales.delete	2026-09-29 12:32:21.525545+02
d744b5b6-9360-4f95-ba22-10f9e62e4caa	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.create	2026-09-29 12:32:21.525545+02
6eb5da35-862d-4a19-9126-5d0c43164797	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.delete	2026-09-29 12:32:21.525545+02
55706c4f-cefc-4c48-81ab-096fadf2cb81	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.approve	2026-09-29 12:32:21.525545+02
8689c6bf-ed42-45a3-a539-ac509cffa6f4	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.create	2026-09-29 12:32:21.525545+02
c13c44e3-9fca-44d1-a1c9-5d2150def602	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.delete	2026-09-29 12:32:21.525545+02
05b34478-09fe-4ec0-92ed-b64fb20e9248	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.print	2026-09-29 12:32:21.525545+02
036f03bb-626d-4ea8-9ebb-f56c3afa8f88	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.create	2026-09-29 12:32:21.525545+02
080df01c-b5a1-4680-a6ca-32baa1b78160	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.delete	2026-09-29 12:32:21.525545+02
db6a7693-22ea-44b4-bf67-5f37af117282	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.approve	2026-09-29 12:32:21.525545+02
7c4e5027-5507-4d13-bc33-6ddd1aff39fb	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.create	2026-09-29 12:32:21.525545+02
e6052e6f-7985-4e06-8a80-2fd91666d0e5	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.delete	2026-09-29 12:32:21.525545+02
9e135e01-9179-493e-a848-a71e6608828e	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.print	2026-09-29 12:32:21.525545+02
1d9cebb2-7f2c-4fa7-a7ab-3b92510fb87f	06b64a50-60d0-48c1-a502-981fcdba184b	users.create	2026-09-29 12:32:21.525545+02
997e224c-8059-4aa1-9aa5-c3df79451550	06b64a50-60d0-48c1-a502-981fcdba184b	users.delete	2026-09-29 12:32:21.525545+02
d4a534b4-6044-4257-8ac3-9c0b1de56e6d	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.read	2026-09-29 12:32:21.525545+02
0219f883-fa49-4577-a5b5-feadb66fb3f2	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.edit	2026-09-29 12:32:21.525545+02
5192aacb-42fd-4fd1-8b00-7a5685773e08	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.print	2026-09-29 12:15:10.959745+02
8d7226f8-2496-4d4c-9e81-710f8cfc9925	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.read	2026-09-29 12:15:10.959745+02
8d128957-ac43-427b-80f7-ea57549599dc	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.create	2026-09-29 12:15:10.959745+02
51a8ee0d-0aa2-483b-9554-08f2bdd98a73	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.edit	2026-09-29 12:15:10.959745+02
6b757b65-6fbb-4e00-8dee-6b9511a7abe1	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.delete	2026-09-29 12:15:10.959745+02
316acea7-3c44-4896-b415-7c6397d44905	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.approve	2026-09-29 12:15:10.959745+02
1d7a720b-7e3a-4189-aa3a-4b849d0221da	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-receipt.print	2026-09-29 12:15:10.959745+02
ec3c8a53-69b2-413c-b213-d5faa44dc0b8	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.read	2026-09-29 12:15:10.959745+02
a70f942b-a5bf-4b1b-8e3b-a01d9f6d735a	b382e018-e246-4860-8a97-4f12f9da35e6	roles.approve	2026-09-01 08:11:37.901273+02
083f780c-9d26-4249-9d83-de090d398040	b382e018-e246-4860-8a97-4f12f9da35e6	users.read	2026-09-01 08:11:37.901273+02
8b25ad30-ebbb-4165-864f-102bbe6a278f	b382e018-e246-4860-8a97-4f12f9da35e6	users.create	2026-09-01 08:11:37.901273+02
58e62eff-d889-4a11-bed3-a7bf4a44e6b5	b382e018-e246-4860-8a97-4f12f9da35e6	users.edit	2026-09-01 08:11:37.901273+02
66156f74-57fe-4fdd-87ae-6007edbcf693	b382e018-e246-4860-8a97-4f12f9da35e6	users.delete	2026-09-01 08:11:37.901273+02
800eea8d-1c22-4146-ae15-1c7afa6e70ce	b382e018-e246-4860-8a97-4f12f9da35e6	users.approve	2026-09-01 08:11:37.901273+02
89ede87e-3e8d-43f9-abe3-0b85ae11303f	b382e018-e246-4860-8a97-4f12f9da35e6	user-permission.read	2026-09-01 08:11:37.901273+02
0a4fc8ab-afdc-4d0b-bdd4-0168eb3e069b	b382e018-e246-4860-8a97-4f12f9da35e6	user-permission.create	2026-09-01 08:11:37.901273+02
5a9573e1-d83d-4a21-9864-544898c74134	b382e018-e246-4860-8a97-4f12f9da35e6	user-permission.edit	2026-09-01 08:11:37.901273+02
58addc49-027e-4c4c-949a-060c164071b8	b382e018-e246-4860-8a97-4f12f9da35e6	user-permission.delete	2026-09-01 08:11:37.901273+02
886efd40-7e61-4541-abde-4f073bfa625a	b382e018-e246-4860-8a97-4f12f9da35e6	user-permission.approve	2026-09-01 08:11:37.901273+02
1ae1f462-7068-43ec-9aa2-9349fa6e8579	b382e018-e246-4860-8a97-4f12f9da35e6	branches.read	2026-09-01 08:11:37.901273+02
744d62ce-bf7e-4267-a73b-054134cb9290	b382e018-e246-4860-8a97-4f12f9da35e6	branches.create	2026-09-01 08:11:37.901273+02
628c568a-54f3-4635-ad5a-d681f1bd587c	b382e018-e246-4860-8a97-4f12f9da35e6	branches.edit	2026-09-01 08:11:37.901273+02
446a4dbc-67de-4661-9396-6bf497fac948	b382e018-e246-4860-8a97-4f12f9da35e6	branches.delete	2026-09-01 08:11:37.901273+02
2a81795a-ed64-4d40-a6f6-754a576a69c8	b382e018-e246-4860-8a97-4f12f9da35e6	branches.approve	2026-09-01 08:11:37.901273+02
825d3cc3-f899-44d9-9e89-c343d92fb3d4	b382e018-e246-4860-8a97-4f12f9da35e6	branch-master.read	2026-09-01 08:11:37.901273+02
6148a18e-0935-4fd8-aab4-7349ed521cea	b382e018-e246-4860-8a97-4f12f9da35e6	branch-master.create	2026-09-01 08:11:37.901273+02
714c1161-31de-4486-90d7-3d979bb1dc41	b382e018-e246-4860-8a97-4f12f9da35e6	branch-master.edit	2026-09-01 08:11:37.901273+02
15b87872-ce3b-421a-a211-7be2250158d1	b382e018-e246-4860-8a97-4f12f9da35e6	branch-master.delete	2026-09-01 08:11:37.901273+02
628fae24-8227-4185-997e-1ffbf5c3efc1	b382e018-e246-4860-8a97-4f12f9da35e6	branch-master.approve	2026-09-01 08:11:37.901273+02
ca502ecd-db9d-4d69-8cb5-f6799f6f296a	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-order.read	2026-09-01 08:11:37.901273+02
0c119dc0-dc7f-4489-9a29-6919c18905d6	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-order.create	2026-09-01 08:11:37.901273+02
c43491d8-9b64-45a4-b02f-5eb5df2936b0	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-order.edit	2026-09-01 08:11:37.901273+02
b88d0569-a458-4aac-9cb0-4d1530513d06	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-order.delete	2026-09-01 08:11:37.901273+02
25d52d41-3dee-4f01-9ec6-96784990d6d4	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-order.approve	2026-09-01 08:11:37.901273+02
1e74ea23-0cb1-4919-addb-978b6a79f05f	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-invoice.read	2026-09-01 08:11:37.901273+02
456f6182-8f0a-4619-99fb-c086b9d3aa15	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-invoice.create	2026-09-01 08:11:37.901273+02
e9439e83-58aa-43b6-a012-994bb92cfbcc	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-invoice.edit	2026-09-01 08:11:37.901273+02
7f0897ee-4306-4a38-8ffc-2724b1781575	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-invoice.delete	2026-09-01 08:11:37.901273+02
40a43b5c-9921-4b5b-b5d6-6648b6266eb1	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-invoice.approve	2026-09-01 08:11:37.901273+02
fce00b30-7410-4250-8a44-86d937a82227	b382e018-e246-4860-8a97-4f12f9da35e6	sales.read	2026-09-01 08:11:37.901273+02
bc5b20d1-456f-462f-ab72-4a98821b3ae1	b382e018-e246-4860-8a97-4f12f9da35e6	sales.create	2026-09-01 08:11:37.901273+02
052f7cae-5f42-48cd-a2fc-2c331d3c5c60	b382e018-e246-4860-8a97-4f12f9da35e6	sales.edit	2026-09-01 08:11:37.901273+02
d5a77973-51cd-4277-a74c-5b5ae19f3fe1	b382e018-e246-4860-8a97-4f12f9da35e6	sales.delete	2026-09-01 08:11:37.901273+02
b49ebebd-38f2-4e31-8b8a-c495c720364e	b382e018-e246-4860-8a97-4f12f9da35e6	sales.approve	2026-09-01 08:11:37.901273+02
6febe13a-6786-4a36-94e1-06f3fe2436b2	b382e018-e246-4860-8a97-4f12f9da35e6	loading-dispatch.read	2026-09-01 08:11:37.901273+02
1c8e62e5-8ea2-4f6e-942b-1fcc3145f87d	b382e018-e246-4860-8a97-4f12f9da35e6	loading-dispatch.create	2026-09-01 08:11:37.901273+02
8ecf0ae9-7f69-43db-a2f8-543b29bec6b7	b382e018-e246-4860-8a97-4f12f9da35e6	loading-dispatch.edit	2026-09-01 08:11:37.901273+02
e033fa57-2f10-47de-9f48-433393fe8afb	b382e018-e246-4860-8a97-4f12f9da35e6	loading-dispatch.delete	2026-09-01 08:11:37.901273+02
ef2ffdff-f778-4fda-a638-14d786b2361c	b382e018-e246-4860-8a97-4f12f9da35e6	loading-dispatch.approve	2026-09-01 08:11:37.901273+02
c01237d9-66be-453c-8a38-7a5b5ca79314	b382e018-e246-4860-8a97-4f12f9da35e6	customer-receipt.read	2026-09-01 08:11:37.901273+02
731baffd-f258-4268-987d-8408fcf00af1	b382e018-e246-4860-8a97-4f12f9da35e6	customer-receipt.create	2026-09-01 08:11:37.901273+02
a1ca0302-47ca-4d7e-89a8-93194529f94c	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.create	2026-09-29 12:15:10.959745+02
c6d6ccbf-6022-4187-af64-5a43b010e82f	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.edit	2026-09-29 12:15:10.959745+02
000d7d1a-1b15-4262-8698-fbf51836be48	b382e018-e246-4860-8a97-4f12f9da35e6	customer-receipt.edit	2026-09-01 08:11:37.901273+02
9bb1e576-224a-408f-a0a4-08df6b563ca9	b382e018-e246-4860-8a97-4f12f9da35e6	customer-receipt.delete	2026-09-01 08:11:37.901273+02
947381ca-b600-49d4-8918-893cd1bce340	b382e018-e246-4860-8a97-4f12f9da35e6	customer-receipt.approve	2026-09-01 08:11:37.901273+02
b902a7fe-c4ae-474c-a147-6b802b91e180	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-payment.read	2026-09-01 08:11:37.901273+02
3192dfdb-b48c-4bde-baa5-8ea1efe8756d	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-payment.create	2026-09-01 08:11:37.901273+02
98f11bcc-2e9c-4298-b8f8-382ab1d1ea21	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-payment.edit	2026-09-01 08:11:37.901273+02
e963cc12-005a-432f-a192-2ebcd9f374e0	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-payment.delete	2026-09-01 08:11:37.901273+02
a50c3116-c0e6-488b-afb9-0d996288ea33	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-payment.approve	2026-09-01 08:11:37.901273+02
b0dd8508-d95c-4232-a80e-031c50e66e3f	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance.read	2026-09-01 08:11:37.901273+02
bc63abb0-d5aa-424b-9821-731e1588ec84	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance.create	2026-09-01 08:11:37.901273+02
588c5175-b099-4af4-8592-40a62a0799c0	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance.edit	2026-09-01 08:11:37.901273+02
72e564ca-3b46-4308-aacc-6806d12d25c3	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance.delete	2026-09-01 08:11:37.901273+02
a077f7ab-074c-4d7d-9e31-2d9dff0adde6	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance.approve	2026-09-01 08:11:37.901273+02
33c4bea0-36ff-4354-81e2-0c2f5bb669d2	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-register.read	2026-09-01 08:11:37.901273+02
df9b95d1-5b12-48f6-9893-2549d3a518dc	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-register.create	2026-09-01 08:11:37.901273+02
0ee0ed68-0576-4c67-8555-b75a172acfa5	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-register.edit	2026-09-01 08:11:37.901273+02
f4246601-a05d-4f8e-84dd-7ffded3416e2	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-register.delete	2026-09-01 08:11:37.901273+02
94395496-5dc0-4898-89b1-64f73e7c2d07	b382e018-e246-4860-8a97-4f12f9da35e6	purchase-register.approve	2026-09-01 08:11:37.901273+02
4f80b8cf-9eaf-4d6a-be9b-af03f48b7539	b382e018-e246-4860-8a97-4f12f9da35e6	sales-register.read	2026-09-01 08:11:37.901273+02
4e69f59c-d332-48e0-9c72-d015e87712ad	b382e018-e246-4860-8a97-4f12f9da35e6	sales-register.create	2026-09-01 08:11:37.901273+02
f02cb126-e4d5-4b79-9c88-233ac1a2ed9b	b382e018-e246-4860-8a97-4f12f9da35e6	sales-register.edit	2026-09-01 08:11:37.901273+02
131654c8-70d6-47e9-8cd7-8afc1f8bb768	b382e018-e246-4860-8a97-4f12f9da35e6	sales-register.delete	2026-09-01 08:11:37.901273+02
0846361c-7858-4634-bb30-b3e9eb37dd76	b382e018-e246-4860-8a97-4f12f9da35e6	sales-register.approve	2026-09-01 08:11:37.901273+02
fff5a58e-3b4e-4b25-8c56-d231ffbd550d	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-statement.read	2026-09-01 08:11:37.901273+02
7c646b2a-5ffb-4c32-9dbe-a64cb6d2ee6e	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-statement.create	2026-09-01 08:11:37.901273+02
3cbe0787-92b0-4edb-9f04-eb25222b1c52	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-statement.edit	2026-09-01 08:11:37.901273+02
0e2d169a-3119-4f32-9d5e-d361652981e0	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-statement.delete	2026-09-01 08:11:37.901273+02
b3cd4b96-1b8c-4b00-bca1-c6c52d174fee	b382e018-e246-4860-8a97-4f12f9da35e6	supplier-statement.approve	2026-09-01 08:11:37.901273+02
d37a5fb1-5195-4b61-be05-a51876328fec	b382e018-e246-4860-8a97-4f12f9da35e6	customer-statement.read	2026-09-01 08:11:37.901273+02
47c07270-a504-4ec0-ab4d-afd7b335ec16	b382e018-e246-4860-8a97-4f12f9da35e6	customer-statement.create	2026-09-01 08:11:37.901273+02
472c536f-ac52-465e-867e-f7e923a7780c	b382e018-e246-4860-8a97-4f12f9da35e6	customer-statement.edit	2026-09-01 08:11:37.901273+02
68e3ba06-d58a-43b8-b38a-23541426ab9c	b382e018-e246-4860-8a97-4f12f9da35e6	customer-statement.delete	2026-09-01 08:11:37.901273+02
b0427399-55b4-401b-bff8-afe6bc79905b	b382e018-e246-4860-8a97-4f12f9da35e6	customer-statement.approve	2026-09-01 08:11:37.901273+02
c70762dd-0b0c-48c7-b974-33a11114b829	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance-report.read	2026-09-01 08:11:37.901273+02
75d2a2bd-acb7-4598-8857-0a07fd1e3370	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance-report.create	2026-09-01 08:11:37.901273+02
4db220da-7f37-4a41-84fb-2f800eb26190	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance-report.edit	2026-09-01 08:11:37.901273+02
af45ab6e-3150-41a8-9378-e06398dde876	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance-report.delete	2026-09-01 08:11:37.901273+02
be98f3fc-a04d-4ab0-8946-fbfb0c900c53	b382e018-e246-4860-8a97-4f12f9da35e6	labour-attendance-report.approve	2026-09-01 08:11:37.901273+02
f54cf4ba-b409-4cff-b933-5caa3bfa84d1	b382e018-e246-4860-8a97-4f12f9da35e6	pending-dispatch.read	2026-09-01 08:11:37.901273+02
9a95ac86-512b-4506-817d-0946b1f2a358	b382e018-e246-4860-8a97-4f12f9da35e6	pending-dispatch.create	2026-09-01 08:11:37.901273+02
f0085111-9697-4bff-9585-c634eefc954f	b382e018-e246-4860-8a97-4f12f9da35e6	pending-dispatch.edit	2026-09-01 08:11:37.901273+02
1a9042fa-9c64-4e2a-a1b1-7fc23045cf77	b382e018-e246-4860-8a97-4f12f9da35e6	pending-dispatch.delete	2026-09-01 08:11:37.901273+02
d0a3e7e1-096e-4fb1-b0da-5d32e7f2443f	b382e018-e246-4860-8a97-4f12f9da35e6	pending-dispatch.approve	2026-09-01 08:11:37.901273+02
0337f0f8-364a-448f-b831-91c476800299	b382e018-e246-4860-8a97-4f12f9da35e6	outstanding.read	2026-09-01 08:11:37.901273+02
1ed8a48f-004f-4865-a5c3-abab7142ada3	b382e018-e246-4860-8a97-4f12f9da35e6	outstanding.create	2026-09-01 08:11:37.901273+02
725c898c-9171-461b-acb8-883dadc09399	b382e018-e246-4860-8a97-4f12f9da35e6	outstanding.edit	2026-09-01 08:11:37.901273+02
80a51b4a-1b04-4fb9-aa8b-b2b4b44b19b7	b382e018-e246-4860-8a97-4f12f9da35e6	outstanding.delete	2026-09-01 08:11:37.901273+02
e31ee4f4-d441-4681-8fa5-cfb1cb4d291d	b382e018-e246-4860-8a97-4f12f9da35e6	outstanding.approve	2026-09-01 08:11:37.901273+02
bc04b1fc-56ca-4281-8a42-a684f415d417	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	dashboard.read	2026-09-02 07:13:41.279481+02
f9d57e7e-1f18-44df-ba33-9005a0fc861e	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	dashboard.create	2026-09-02 07:13:41.279481+02
5227f84b-8702-4dde-b9ab-390f3492c9cc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	dashboard.edit	2026-09-02 07:13:41.279481+02
5ae89cfa-e5bd-42e3-8f85-05c8717cb0a8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	dashboard.delete	2026-09-02 07:13:41.279481+02
741c86b4-aeb4-4d39-b87e-0d9a26c5c2ef	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	dashboard.approve	2026-09-02 07:13:41.279481+02
be9c3dc3-10a0-429a-b455-49fd52f37ac8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	organization.read	2026-09-02 07:13:41.279481+02
6ef97d13-8f3a-4b07-bfd0-0ec22c7604f8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	organization.create	2026-09-02 07:13:41.279481+02
d8803a77-c44f-4310-b61c-4063f0de2ae2	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	organization.edit	2026-09-02 07:13:41.279481+02
b5e68028-2df3-4ed0-890d-af6c91b18954	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	organization.delete	2026-09-02 07:13:41.279481+02
ab79f37e-942f-4671-aabd-5a6a35aa337f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	organization.approve	2026-09-02 07:13:41.279481+02
d9ec3505-227d-4a3f-97f4-10ffdbc20829	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	item.read	2026-09-02 07:13:41.279481+02
f027bd48-b26a-4b33-a6e0-bd3f394d4f27	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	item.create	2026-09-02 07:13:41.279481+02
2319367d-20b5-4e7a-b2e4-df9a869a78d1	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	item.edit	2026-09-02 07:13:41.279481+02
fd928a5c-eaba-4aee-939a-2be88f922995	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	item.delete	2026-09-02 07:13:41.279481+02
c75800bd-39d4-46bd-8011-856e2d2c23b0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	item.approve	2026-09-02 07:13:41.279481+02
2372ef28-1adc-497e-abdd-d75f7b681e97	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	gunnybag.read	2026-09-02 07:13:41.279481+02
400fd0fa-e7be-4f3b-9017-e65f5fa17d25	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	gunnybag.create	2026-09-02 07:13:41.279481+02
7fa10e90-3556-412c-b00a-1685aeda16f2	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	gunnybag.edit	2026-09-02 07:13:41.279481+02
84afbed5-44ca-4139-b33b-3ecec073a65a	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	gunnybag.delete	2026-09-02 07:13:41.279481+02
b1ef8cfb-a22d-489a-a22f-4fcdd144368f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	gunnybag.approve	2026-09-02 07:13:41.279481+02
084a3c93-da47-4861-9293-c8dbf2051884	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier.read	2026-09-02 07:13:41.279481+02
5b4db96b-dfd4-431c-8d63-d04eb76c051f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier.create	2026-09-02 07:13:41.279481+02
b74cd4f7-8e92-49e3-a153-7f9fec51c258	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier.edit	2026-09-02 07:13:41.279481+02
f2c898b9-432c-4ecd-8915-dab3ecb06c2a	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier.delete	2026-09-02 07:13:41.279481+02
c79b72cf-9d6c-4cf6-bb56-e135b1997928	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier.approve	2026-09-02 07:13:41.279481+02
c3d10d60-1849-43fc-a5f6-4ce51c6ddab5	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer.read	2026-09-02 07:13:41.279481+02
3ef8b77e-7dc5-4923-9204-e61cb7e2d9cf	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer.create	2026-09-02 07:13:41.279481+02
267e364c-bc1a-4060-91b2-d44093f5f477	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer.edit	2026-09-02 07:13:41.279481+02
4ecb0811-4c52-4cf5-87c5-a6f79cb493be	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer.delete	2026-09-02 07:13:41.279481+02
beba8462-39c2-4ded-9769-84bbcde7c4f8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer.approve	2026-09-02 07:13:41.279481+02
702dca59-59cb-4500-b70f-cf16e91bf3be	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour.read	2026-09-02 07:13:41.279481+02
d91e82b0-5b31-471d-8d03-461ae9effa50	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour.create	2026-09-02 07:13:41.279481+02
2bbdf9cc-4066-42d5-82d8-2f5ad45097da	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour.edit	2026-09-02 07:13:41.279481+02
c994baed-7e2f-4869-bf6c-39efc8c8e1e2	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour.delete	2026-09-02 07:13:41.279481+02
6bd91f6e-e68d-4ac1-a243-a3bae1f9a9e5	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour.approve	2026-09-02 07:13:41.279481+02
f2308863-541a-4998-b84a-64c1cbc8f6dd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	bagpurchase.read	2026-09-02 07:13:41.279481+02
28cba01d-c897-482a-83fe-c8cd9f27cda0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	bagpurchase.create	2026-09-02 07:13:41.279481+02
790905b3-cc20-43bc-8013-9ba17a6bfc4f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	bagpurchase.edit	2026-09-02 07:13:41.279481+02
8a1167ea-d36f-4eb6-92be-17dcbae511d0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	bagpurchase.delete	2026-09-02 07:13:41.279481+02
72a49437-932e-4906-b79c-584594d46724	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	bagpurchase.approve	2026-09-02 07:13:41.279481+02
87b58edf-c93e-417c-9174-abdc52e595d5	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	roles.read	2026-09-02 07:13:41.279481+02
31d0b8e9-8904-4ebf-ac2a-d5c70a6f0e4c	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	roles.create	2026-09-02 07:13:41.279481+02
9351727e-14f5-42bb-afe5-1b0202c6e0da	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	roles.edit	2026-09-02 07:13:41.279481+02
f2737ad0-8343-4dc0-bcf9-e0f100cf4ed5	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	roles.delete	2026-09-02 07:13:41.279481+02
c5421ad1-b01a-4f84-810d-e5ab647999f4	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	roles.approve	2026-09-02 07:13:41.279481+02
6cbcafe6-e89a-44f5-8a71-d8d9524323bd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	users.read	2026-09-02 07:13:41.279481+02
088dcf60-6e75-4d2b-95eb-1385143220a9	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	users.create	2026-09-02 07:13:41.279481+02
1fc2a436-de44-43f9-a947-998d2e0a2a43	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	users.edit	2026-09-02 07:13:41.279481+02
90b1d551-932f-48cf-a54d-b80ac9caf0f7	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	users.delete	2026-09-02 07:13:41.279481+02
738af4ef-472d-4697-a7a9-7538dc92ae33	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	users.approve	2026-09-02 07:13:41.279481+02
16d0d14e-537a-4b4f-b1d9-36c1e0c636b1	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	user-permission.read	2026-09-02 07:13:41.279481+02
14e5eb90-44a8-47c8-932f-5b1a3a0cec08	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	user-permission.create	2026-09-02 07:13:41.279481+02
f3fedfe4-2d35-422f-ae1c-0f994fe2d9a8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	user-permission.edit	2026-09-02 07:13:41.279481+02
5b752637-fbe0-4cb5-8834-a592d01a0f15	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	user-permission.delete	2026-09-02 07:13:41.279481+02
cdeb45d6-b576-42ce-a557-2610d9f268a0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	user-permission.approve	2026-09-02 07:13:41.279481+02
6488fcb3-6d6b-4273-8b80-fcca2a5b38ce	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branches.read	2026-09-02 07:13:41.279481+02
862cf2ac-66a4-4c77-b898-0c644ef65d07	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branches.create	2026-09-02 07:13:41.279481+02
2d372805-5bf9-474d-8f02-726d2271b1fa	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branches.edit	2026-09-02 07:13:41.279481+02
1424f409-8c76-4ede-872a-0303115ca602	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branches.delete	2026-09-02 07:13:41.279481+02
3d370204-282d-4e5f-aa3c-7379fa7bff3e	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branches.approve	2026-09-02 07:13:41.279481+02
2c788a8f-fb9b-4ce4-a20d-bdecb37f45ce	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branch-master.read	2026-09-02 07:13:41.279481+02
fefd0981-1a94-435b-8379-64d1a3028d59	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branch-master.create	2026-09-02 07:13:41.279481+02
9aafd44e-9f28-4fa0-8d02-297bd94593f2	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branch-master.edit	2026-09-02 07:13:41.279481+02
86f47aeb-3dfc-4764-9956-3d18c09f294a	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branch-master.delete	2026-09-02 07:13:41.279481+02
31f71e77-0f83-458b-b2b2-b0c34b841c58	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	branch-master.approve	2026-09-02 07:13:41.279481+02
271b3136-60f1-4dbc-9c22-be980cd889f7	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-order.read	2026-09-02 07:13:41.279481+02
1f50fb34-adc7-4ef4-b65e-5be5e0ea9775	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-order.create	2026-09-02 07:13:41.279481+02
9f7ee1dc-dc56-49c7-86c8-3f8568fbc5fd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-order.edit	2026-09-02 07:13:41.279481+02
d1280c29-76cf-418a-b1c7-cc68397cda94	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-order.delete	2026-09-02 07:13:41.279481+02
30516957-9dcf-4a2e-a7ad-24709b39b4b0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-order.approve	2026-09-02 07:13:41.279481+02
1021b9f3-0801-454d-a705-912775046148	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-invoice.read	2026-09-02 07:13:41.279481+02
c65cc63f-3320-4131-82ef-135c5c7df56a	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-invoice.create	2026-09-02 07:13:41.279481+02
f0d8bfc2-47c6-432e-aafa-73b5f022ddb0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-invoice.edit	2026-09-02 07:13:41.279481+02
bc968f51-ab7b-4369-869d-4f6d0d207183	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-invoice.delete	2026-09-02 07:13:41.279481+02
a0a31a4c-589a-4852-a4db-1e30a806973b	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-invoice.approve	2026-09-02 07:13:41.279481+02
3030f200-c52d-4157-bc78-a86457a6fbde	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales.read	2026-09-02 07:13:41.279481+02
67e25786-efa8-4db9-8902-19b0dbdd61db	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales.create	2026-09-02 07:13:41.279481+02
e8256111-41b7-49d3-b420-fd0265d45bfc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales.edit	2026-09-02 07:13:41.279481+02
a4dc6bec-47b6-49aa-88c7-11d7488425be	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales.delete	2026-09-02 07:13:41.279481+02
749e9fee-ee44-4fdf-8952-40863e264f95	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales.approve	2026-09-02 07:13:41.279481+02
125f4724-aae4-45f3-840d-41803b0ca7cf	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	loading-dispatch.read	2026-09-02 07:13:41.279481+02
28f78a48-8382-4c7b-ae7b-d9575df695dc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	loading-dispatch.create	2026-09-02 07:13:41.279481+02
59450d02-0840-4853-a60d-5f0ca45145c4	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	loading-dispatch.edit	2026-09-02 07:13:41.279481+02
83763173-5ce1-4c22-8664-6fdd1407391b	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	loading-dispatch.delete	2026-09-02 07:13:41.279481+02
435bf01b-3cc3-4d34-8727-7f63ced09201	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	loading-dispatch.approve	2026-09-02 07:13:41.279481+02
31a51fd1-25c5-45a4-8bfb-b13be023b16d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-receipt.read	2026-09-02 07:13:41.279481+02
0e2483d4-4bc3-4ac9-9420-b6ddf9121711	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-receipt.create	2026-09-02 07:13:41.279481+02
a4cd6f7b-da1c-47f0-a6e0-b90dba93b1ce	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-receipt.edit	2026-09-02 07:13:41.279481+02
13afa570-7330-4878-a010-062a850ea90c	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-receipt.delete	2026-09-02 07:13:41.279481+02
5ef683d5-c339-4494-9f73-e3192a0c6668	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-receipt.approve	2026-09-02 07:13:41.279481+02
b739e499-cfd0-4dca-9157-02980432e9e0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-payment.read	2026-09-02 07:13:41.279481+02
d7470fef-8d58-4b6d-9c2f-ffe08bb19a68	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-payment.create	2026-09-02 07:13:41.279481+02
c3d74f39-87cb-4755-8314-73ddc107868d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-payment.edit	2026-09-02 07:13:41.279481+02
f810432a-4024-4f16-9956-a87e4dff4231	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-payment.delete	2026-09-02 07:13:41.279481+02
02cbac34-c93c-4231-818d-13d507a00b3f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-payment.approve	2026-09-02 07:13:41.279481+02
67b65e04-fb41-4348-886e-e39fae7fa390	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance.read	2026-09-02 07:13:41.279481+02
e28646f4-f391-4b55-a01e-0026d2e5725b	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance.create	2026-09-02 07:13:41.279481+02
05d654f6-5265-4e82-b05b-8135b455eec8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance.edit	2026-09-02 07:13:41.279481+02
955024f5-c954-4d90-b2e8-a4f7c14de28b	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance.delete	2026-09-02 07:13:41.279481+02
c1085875-a10a-4c79-9ab1-ea5ea6f2562d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance.approve	2026-09-02 07:13:41.279481+02
aa9de90d-3896-4695-bce5-d25a8eb8383d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-register.read	2026-09-02 07:13:41.279481+02
cfdbedd3-7f7a-40a6-8f0f-ffc252b02cd0	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-register.create	2026-09-02 07:13:41.279481+02
3f546646-33a4-4471-9847-c3cdebebe81d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-register.edit	2026-09-02 07:13:41.279481+02
54f9b626-76ac-4b7c-87b0-112dcefd6ca8	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-register.delete	2026-09-02 07:13:41.279481+02
e8643699-e221-419a-96a4-f51b3e690499	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	purchase-register.approve	2026-09-02 07:13:41.279481+02
b2919174-a2a7-4853-814b-8dc72acb9c95	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales-register.read	2026-09-02 07:13:41.279481+02
5c2e8f9a-825f-4b1e-837e-98d05bc0b434	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales-register.create	2026-09-02 07:13:41.279481+02
d9d89df0-1024-40e7-8849-9abbad2160dd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales-register.edit	2026-09-02 07:13:41.279481+02
c28c71cd-c8d8-4080-9c4f-6291435a1fb1	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales-register.delete	2026-09-02 07:13:41.279481+02
74d27aba-1615-4379-a6f2-bff0717bcb43	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	sales-register.approve	2026-09-02 07:13:41.279481+02
04012fc6-63f7-4030-8992-e8cd9dc31924	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-statement.read	2026-09-02 07:13:41.279481+02
8e0424b5-f392-4c1d-b4cd-3eef53d7affd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-statement.create	2026-09-02 07:13:41.279481+02
11456bb5-a867-46a3-89a4-77c13b255e3f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-statement.edit	2026-09-02 07:13:41.279481+02
bd428fce-6a2f-454f-a462-89a00c426300	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-statement.delete	2026-09-02 07:13:41.279481+02
e70e6f7c-05fd-48af-bc5f-14ed600f8155	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	supplier-statement.approve	2026-09-02 07:13:41.279481+02
2c575801-1d20-49bd-a4b9-ce8d08a1c09d	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-statement.read	2026-09-02 07:13:41.279481+02
384908c7-be0c-446e-a23c-4c3a1cdf8fbc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-statement.create	2026-09-02 07:13:41.279481+02
f2318427-9609-4ced-9ae3-5e5526ba1dcc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-statement.edit	2026-09-02 07:13:41.279481+02
32030929-4294-432e-b9a7-83f6502ca8f4	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-statement.delete	2026-09-02 07:13:41.279481+02
6234e3b8-eba7-418f-9ebd-477a57592aa9	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	customer-statement.approve	2026-09-02 07:13:41.279481+02
5427d73b-6e71-48e8-849f-8fcbd97d6312	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance-report.read	2026-09-02 07:13:41.279481+02
db47cb12-9842-401c-9212-a4bc771fc579	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance-report.create	2026-09-02 07:13:41.279481+02
68293635-910a-44bc-98f6-eee9b9ad63ab	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance-report.edit	2026-09-02 07:13:41.279481+02
d481eb2d-284d-423c-bfa8-fcd7507c50ac	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance-report.delete	2026-09-02 07:13:41.279481+02
af34add9-b4a3-4b2e-94b2-23f8c1d5212a	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	labour-attendance-report.approve	2026-09-02 07:13:41.279481+02
60336c14-4b0a-4593-9361-af01f8001459	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	pending-dispatch.read	2026-09-02 07:13:41.279481+02
3a23ffad-e1ab-43ab-884a-ce3f86c2e96b	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	pending-dispatch.create	2026-09-02 07:13:41.279481+02
42102ccc-fead-4c15-9947-dfc0169b6111	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	pending-dispatch.edit	2026-09-02 07:13:41.279481+02
4a8044e8-96d3-45d9-b99b-ced24eab5dbb	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	pending-dispatch.delete	2026-09-02 07:13:41.279481+02
845e166d-50cc-4f47-be89-bdb0fa610e06	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	pending-dispatch.approve	2026-09-02 07:13:41.279481+02
d147e246-2967-49aa-af0b-37bb662200e6	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	outstanding.read	2026-09-02 07:13:41.279481+02
d8f83f4b-5a95-4509-8b12-fd8199013efc	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	outstanding.create	2026-09-02 07:13:41.279481+02
3b26529e-dec2-46b5-ae2e-deb375782f89	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	outstanding.edit	2026-09-02 07:13:41.279481+02
d8a64734-b72d-4a18-bcec-4a683231640f	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	outstanding.delete	2026-09-02 07:13:41.279481+02
157977f4-5f8b-4a5f-955a-460346e68fbd	b2dc6e53-c59c-403f-9fa9-5dba9afdff8c	outstanding.approve	2026-09-02 07:13:41.279481+02
fcb1fcb1-7e28-49fc-b3b7-cc889a19c7cf	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	bagpurchase.approve	2026-09-17 06:59:17.773975+02
b203b23a-3483-48a8-bfb5-7887401fcc4a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	bagpurchase.create	2026-09-17 06:59:17.773975+02
b7e8d46c-f032-44ab-bfcd-953f5cb9f90a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	bagpurchase.delete	2026-09-17 06:59:17.773975+02
034d297a-82a3-40b5-a7fd-113a60a6dff7	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	bagpurchase.edit	2026-09-17 06:59:17.773975+02
b91c621a-a61d-48c9-9659-459ee8af6290	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	bagpurchase.read	2026-09-17 06:59:17.773975+02
3d5ec4e5-b7ce-4a9f-9686-af66fee44836	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branch-master.approve	2026-09-17 06:59:17.773975+02
82b32cd8-c8e3-4a56-8b9d-b9a4b7ea370b	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branch-master.create	2026-09-17 06:59:17.773975+02
ea86d560-b3c7-40ab-b2fa-fc271de68493	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branch-master.delete	2026-09-17 06:59:17.773975+02
71c8353a-8a63-42c7-a807-cf20368af975	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branch-master.edit	2026-09-17 06:59:17.773975+02
dc03813f-9f85-49c6-9778-3c72c9737850	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branch-master.read	2026-09-17 06:59:17.773975+02
0fd07d67-97f3-472f-b9dc-91b95afeb64b	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branches.approve	2026-09-17 06:59:17.773975+02
442ccd73-af34-44c7-9feb-bcc0b1567ba2	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branches.create	2026-09-17 06:59:17.773975+02
f2432bb8-5b5d-4960-9230-b9d75fce16df	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branches.delete	2026-09-17 06:59:17.773975+02
f0ca11b8-8641-449b-85ad-5081e9e80e66	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branches.edit	2026-09-17 06:59:17.773975+02
f7387afd-7f62-4c03-ac3c-e5c59dc5de5a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	branches.read	2026-09-17 06:59:17.773975+02
508b4b5e-9f0e-424e-b429-65d18d1c7e76	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-receipt.approve	2026-09-17 06:59:17.773975+02
6a341d7d-3f43-4155-ab97-75bc0b9d9fe8	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-receipt.create	2026-09-17 06:59:17.773975+02
08c639cf-785c-479b-b4f3-cb06bf6bbd4f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-receipt.delete	2026-09-17 06:59:17.773975+02
4323c52c-f626-407e-8ab4-1249d0ec9a88	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-receipt.edit	2026-09-17 06:59:17.773975+02
2fc902af-8f6d-400d-a38d-f610c5455f93	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-receipt.read	2026-09-17 06:59:17.773975+02
a9c8edc9-7a18-43fa-b159-3abf15348de3	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-statement.approve	2026-09-17 06:59:17.773975+02
dfaed83c-7b78-415b-91ab-cf9db499f5f9	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-statement.create	2026-09-17 06:59:17.773975+02
26fc53f0-cb6a-4397-bb93-b3fa288bf17c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-statement.delete	2026-09-17 06:59:17.773975+02
919afdd3-bd1b-44e3-b994-de682712a40e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-statement.edit	2026-09-17 06:59:17.773975+02
3f188bda-3123-4576-a041-78fbe5397b7d	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer-statement.read	2026-09-17 06:59:17.773975+02
7719b7f5-483a-450c-a1ee-8a260b8f0446	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer.approve	2026-09-17 06:59:17.773975+02
07a22082-4ffb-4646-8f9e-a3fd22bad48c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer.create	2026-09-17 06:59:17.773975+02
a24c0c5c-7c85-4600-81c4-032baf2c342e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer.delete	2026-09-17 06:59:17.773975+02
febe85ee-dc01-40f7-af38-386a5ed28aae	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer.edit	2026-09-17 06:59:17.773975+02
4d165d6e-742a-4247-959f-aa4bb95c9118	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	customer.read	2026-09-17 06:59:17.773975+02
87a0e06c-aad1-4a64-82a7-6158864f81c1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	dashboard.approve	2026-09-17 06:59:17.773975+02
2f73e486-b535-4699-a1de-787431725d07	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	dashboard.create	2026-09-17 06:59:17.773975+02
1c1b21a2-97ee-4ce0-9db4-f10181a8d53f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	dashboard.delete	2026-09-17 06:59:17.773975+02
38174b32-102c-4987-9543-45858ab3be8d	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	dashboard.edit	2026-09-17 06:59:17.773975+02
e1a8788f-a027-41da-a89c-a6a47707d907	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	dashboard.read	2026-09-17 06:59:17.773975+02
d45dfc23-76c3-45b9-8efc-30bf0acb3049	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	gunnybag.approve	2026-09-17 06:59:17.773975+02
a117aaa2-f952-4e34-848d-a9aa72a367b6	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	gunnybag.create	2026-09-17 06:59:17.773975+02
2723d830-9e59-4a48-9540-ff708137bc28	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	gunnybag.delete	2026-09-17 06:59:17.773975+02
8fd9ea00-9be2-4701-a432-8cc7d4cca57a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	gunnybag.edit	2026-09-17 06:59:17.773975+02
0c4d0f4d-88c2-47bd-ad25-6d61188b886b	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	gunnybag.read	2026-09-17 06:59:17.773975+02
24356953-553b-4959-903c-49085bbc1475	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	item.approve	2026-09-17 06:59:17.773975+02
cfc1cefb-a78c-404f-aed5-6e2aa80dfc51	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	item.create	2026-09-17 06:59:17.773975+02
2f7ca5f4-45ff-4736-a8f7-38b937cbb0d1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	item.delete	2026-09-17 06:59:17.773975+02
a37ec967-f8c7-404d-86ec-d12ed2812a98	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	item.edit	2026-09-17 06:59:17.773975+02
0cd3d1d7-c14e-4eac-b184-cce435e26570	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	item.read	2026-09-17 06:59:17.773975+02
60eeba79-2b9f-42b7-bad2-ca87ea878baa	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance-report.approve	2026-09-17 06:59:17.773975+02
2c87d9c8-cd35-48a9-a62b-e5e32b30646d	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance-report.create	2026-09-17 06:59:17.773975+02
cc8ea9db-b96f-4d86-9aa5-4ae9d67e1378	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance-report.delete	2026-09-17 06:59:17.773975+02
edad7588-032f-47e1-b0b4-4d350a633ce7	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance-report.edit	2026-09-17 06:59:17.773975+02
a848ac88-fdb3-4367-9278-b53a7ea31400	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance-report.read	2026-09-17 06:59:17.773975+02
1f7792df-3269-40e5-bb8d-aabe020fa42f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance.approve	2026-09-17 06:59:17.773975+02
5d5521e7-049b-4ba6-908e-97ba5ad53110	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance.create	2026-09-17 06:59:17.773975+02
68e2459c-1b9d-4fa8-80e6-f8e05388163e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance.delete	2026-09-17 06:59:17.773975+02
75918399-bf86-4a36-abab-13559f5e2e8a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance.edit	2026-09-17 06:59:17.773975+02
9a4f5556-5e21-47cb-8c7c-e2630a316a68	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour-attendance.read	2026-09-17 06:59:17.773975+02
5c312763-67f0-4cf8-b1df-5b7c01a9ee4c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour.approve	2026-09-17 06:59:17.773975+02
1daa88b7-5e9a-435d-9ac5-c750cf252446	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour.create	2026-09-17 06:59:17.773975+02
f458b671-e5e2-40bd-936f-57e21ce42053	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour.delete	2026-09-17 06:59:17.773975+02
fd4f9a9c-c9e8-4f38-b417-5b165f609610	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour.edit	2026-09-17 06:59:17.773975+02
e2b07035-a5ec-4f61-a4ef-ff8c87cda6c9	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	labour.read	2026-09-17 06:59:17.773975+02
79d0385b-1867-47d7-8c51-c5877b5b1610	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	loading-dispatch.approve	2026-09-17 06:59:17.773975+02
f6e8115b-e107-4ca2-b59f-d2f86adbd539	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	loading-dispatch.create	2026-09-17 06:59:17.773975+02
d0a0ef23-3162-4c70-9b00-32ceabe78059	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	loading-dispatch.delete	2026-09-17 06:59:17.773975+02
2209b7a2-984d-4637-b852-bd6588d41e0a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	loading-dispatch.edit	2026-09-17 06:59:17.773975+02
8a7b18da-2f17-4c85-b448-8a69461eccea	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	loading-dispatch.read	2026-09-17 06:59:17.773975+02
f64beafe-4933-42dd-8618-e9682e269853	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	organization.approve	2026-09-17 06:59:17.773975+02
f70d2923-a223-4967-9598-b489cbb7beb1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	organization.create	2026-09-17 06:59:17.773975+02
ffb0e975-27a0-43b2-93cd-86ca0f0c8016	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	organization.delete	2026-09-17 06:59:17.773975+02
ad388872-a765-4f9e-8304-11aeed7a0cb5	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	organization.edit	2026-09-17 06:59:17.773975+02
06532840-0614-48c0-a7ad-b990b27d6453	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	organization.read	2026-09-17 06:59:17.773975+02
8606c12c-38fc-47fe-8700-1a47519dc710	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	outstanding.approve	2026-09-17 06:59:17.773975+02
0d41ce9f-2e4b-4bc8-a1ec-1201c07cb816	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	outstanding.create	2026-09-17 06:59:17.773975+02
40e11aec-b276-45bc-8e3e-3cd1af4c4aed	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	outstanding.delete	2026-09-17 06:59:17.773975+02
8360ef09-2d66-4506-a7ad-a2edff11e6bd	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	outstanding.edit	2026-09-17 06:59:17.773975+02
284400a1-7d74-437c-97a5-0e4d491b2c93	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	outstanding.read	2026-09-17 06:59:17.773975+02
596420bf-f6d0-43dd-92b7-eaf6da789b5c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	pending-dispatch.approve	2026-09-17 06:59:17.773975+02
fef834be-145e-42dc-aa75-f58c92be5efd	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	pending-dispatch.create	2026-09-17 06:59:17.773975+02
03001fde-5e1a-4e16-8d59-d7f28bb32005	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	pending-dispatch.delete	2026-09-17 06:59:17.773975+02
f19085b8-665f-4f50-8ef0-2beaac651830	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	pending-dispatch.edit	2026-09-17 06:59:17.773975+02
7c001e6f-2e23-470c-86aa-446b4da0c749	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	pending-dispatch.read	2026-09-17 06:59:17.773975+02
081dce1a-e115-4746-9492-c8d00954a0a6	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-invoice.approve	2026-09-17 06:59:17.773975+02
68fd67e6-199b-40f6-9f20-a4fb94739ec1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-invoice.create	2026-09-17 06:59:17.773975+02
e14a1b6d-251c-4670-b704-ff3ec076e0f1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-invoice.delete	2026-09-17 06:59:17.773975+02
a9e70459-3117-454c-9abf-90ab8adf33f4	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-invoice.edit	2026-09-17 06:59:17.773975+02
fdf89fe1-fcd9-461d-af74-362286c24fd1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-invoice.read	2026-09-17 06:59:17.773975+02
e76a8be0-faa4-4d1e-ba51-2e76b64c2d14	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-order.approve	2026-09-17 06:59:17.773975+02
a82eb353-e005-4947-8aa1-f3d7ef43dc0d	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-order.create	2026-09-17 06:59:17.773975+02
10c8f6b3-454b-4e42-9528-aac8ef76859e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-order.delete	2026-09-17 06:59:17.773975+02
d4f51d04-ceaf-4a09-be8e-abf3cde45688	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-order.edit	2026-09-17 06:59:17.773975+02
bac3b12c-a1a2-4978-b933-e50070d724c3	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-order.read	2026-09-17 06:59:17.773975+02
9df258af-8ae1-4748-a3be-c1505fb4f92e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-register.approve	2026-09-17 06:59:17.773975+02
44e9cef4-f8cd-4d1b-9689-a2a0e66622d4	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-register.create	2026-09-17 06:59:17.773975+02
8a87f686-ad24-483b-903d-c1e5c935a02b	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-register.delete	2026-09-17 06:59:17.773975+02
0f385a82-9493-4d8f-a772-387c721ce261	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-register.edit	2026-09-17 06:59:17.773975+02
5636dd2d-bd2a-44ad-a98b-db02ea829ea1	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	purchase-register.read	2026-09-17 06:59:17.773975+02
61ca2e58-2024-46d0-b7ce-63148119657f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	roles.approve	2026-09-17 06:59:17.773975+02
fb583796-d066-4a80-87c7-015a0d7f1578	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	roles.create	2026-09-17 06:59:17.773975+02
c38695ca-3d20-476a-9ef0-c72f10408af3	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	roles.delete	2026-09-17 06:59:17.773975+02
c0870ea6-21f4-42ce-9a2b-461696551618	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	roles.edit	2026-09-17 06:59:17.773975+02
82adf2d4-6b98-45b5-8722-b0907ababe47	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	roles.read	2026-09-17 06:59:17.773975+02
665e7ca3-c978-4a3b-9692-085641eb6a3b	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales-register.approve	2026-09-17 06:59:17.773975+02
eeda88a1-9510-4de5-b33d-b433f0562e52	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales-register.create	2026-09-17 06:59:17.773975+02
2fdbee06-dc72-4c7b-a949-aec79b30ef6c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales-register.delete	2026-09-17 06:59:17.773975+02
1931b4a0-87f4-4a4e-9e46-edd83ad9748c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales-register.edit	2026-09-17 06:59:17.773975+02
e4805e94-6372-4673-a688-231abeca334f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales-register.read	2026-09-17 06:59:17.773975+02
a98898e9-f572-403f-b6c7-1bfb9509bd77	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales.approve	2026-09-17 06:59:17.773975+02
cf6ba246-ab5d-4b0b-8dab-ce7a6fa604f4	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales.create	2026-09-17 06:59:17.773975+02
c7f9e2f6-71f8-48e9-8f77-15a0d216e3b4	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales.delete	2026-09-17 06:59:17.773975+02
22df5749-5dac-4d88-af32-a4837484c7ea	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales.edit	2026-09-17 06:59:17.773975+02
43cc7806-af99-498b-9682-3b0175a9332a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	sales.read	2026-09-17 06:59:17.773975+02
d2bed990-6fde-4b32-8859-abbe3872b011	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-payment.approve	2026-09-17 06:59:17.773975+02
997cef44-45d2-4f23-a5ab-de8aaed43b40	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-payment.create	2026-09-17 06:59:17.773975+02
ee0bb1ee-d4e0-4afa-9189-82e4e56e1740	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-payment.delete	2026-09-17 06:59:17.773975+02
580b7aa9-0e98-4683-b450-bea94e96a9ef	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-payment.edit	2026-09-17 06:59:17.773975+02
508733c0-032a-4caf-aff1-68c8d6d8af62	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-payment.read	2026-09-17 06:59:17.773975+02
7e6b72cf-5ddd-4843-b219-817534841fbf	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-statement.approve	2026-09-17 06:59:17.773975+02
a730f278-e05c-4411-bdb9-47f6df67f523	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-statement.create	2026-09-17 06:59:17.773975+02
98b80292-6dec-4cb9-86cf-6fbbb192e899	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-statement.delete	2026-09-17 06:59:17.773975+02
2dc2bbe5-630c-4259-acf3-ad86c82c851a	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-statement.edit	2026-09-17 06:59:17.773975+02
c1aaa31e-0996-4747-816f-c331e5f6ad75	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier-statement.read	2026-09-17 06:59:17.773975+02
d7264854-a4dd-4ee4-9269-004466caedba	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier.approve	2026-09-17 06:59:17.773975+02
7870e813-b42d-49db-adcf-d11bf24ed08f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier.create	2026-09-17 06:59:17.773975+02
448bfcb0-5945-4ee3-b1ee-672630d10831	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier.delete	2026-09-17 06:59:17.773975+02
ef47ef75-9623-4f7d-8274-cae70bef01f4	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier.edit	2026-09-17 06:59:17.773975+02
ae5acd62-86cc-4b4f-951f-089278a7cfc5	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	supplier.read	2026-09-17 06:59:17.773975+02
97cf0321-ff64-483f-b71e-f75c78109626	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	user-permission.approve	2026-09-17 06:59:17.773975+02
a0ea994d-37b9-4a72-a560-5f730791b948	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	user-permission.create	2026-09-17 06:59:17.773975+02
472e5d30-da27-4216-8b64-90a5206d5e51	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	user-permission.delete	2026-09-17 06:59:17.773975+02
fe3e325a-b834-4221-9c27-5fa10795451e	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	user-permission.edit	2026-09-17 06:59:17.773975+02
4aa9edba-ff47-4008-bcc0-5ff08cfc40d7	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	user-permission.read	2026-09-17 06:59:17.773975+02
b3ebebeb-2565-4441-9334-1a63650acfce	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	users.approve	2026-09-17 06:59:17.773975+02
1e1e670c-841d-44b3-90c7-b6e3ea2272b5	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	users.create	2026-09-17 06:59:17.773975+02
686211e6-0047-4b76-9b73-01867639cda0	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	users.delete	2026-09-17 06:59:17.773975+02
e3391b03-d461-484b-ba31-738d54b36c05	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	users.edit	2026-09-17 06:59:17.773975+02
814ea245-87f1-40ab-b927-3473fa38d488	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	users.read	2026-09-17 06:59:17.773975+02
ce0382e0-e4f6-4d99-9ec4-cb0f48632848	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.read	2026-09-17 06:59:17.773975+02
c444816e-e86b-45fc-b644-48d3cde7ae2c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.create	2026-09-17 06:59:17.773975+02
d014f212-b456-48e2-b138-e809169a92ff	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.edit	2026-09-17 06:59:17.773975+02
ff224dbd-c968-42f1-b48f-fda1a30ab89c	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.delete	2026-09-17 06:59:17.773975+02
b91b35c9-6c52-4930-9f4f-367edbf3c0eb	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.approve	2026-09-17 06:59:17.773975+02
5bcd0944-80b5-4281-a59f-e08e4c9e3b0f	1f95d7f2-6f4f-439d-bcef-4f4e4741a150	cash-bank-expense.print	2026-09-17 06:59:17.773975+02
68db3c2d-9baf-4827-a2fe-e6de8255bda0	3587588d-8864-4458-8bc9-a60eaaed1a3b	bagpurchase.approve	2026-09-25 14:48:04.8624+02
56a8e3ac-8a58-4096-b529-84b8c20542ce	3587588d-8864-4458-8bc9-a60eaaed1a3b	bagpurchase.create	2026-09-25 14:48:04.8624+02
e8736a40-22d9-45c3-bd93-b9e93d73558f	3587588d-8864-4458-8bc9-a60eaaed1a3b	bagpurchase.delete	2026-09-25 14:48:04.8624+02
f952f01b-691d-4f94-b293-d7f790899412	3587588d-8864-4458-8bc9-a60eaaed1a3b	bagpurchase.edit	2026-09-25 14:48:04.8624+02
3cf4d459-a0e0-4735-8478-3806a6d2ba71	3587588d-8864-4458-8bc9-a60eaaed1a3b	bagpurchase.read	2026-09-25 14:48:04.8624+02
6d0ddd18-7b48-4a79-86b6-5b09d635ef85	3587588d-8864-4458-8bc9-a60eaaed1a3b	branch-master.approve	2026-09-25 14:48:04.8624+02
c0362057-abfe-4505-a9b0-0969326d7f62	3587588d-8864-4458-8bc9-a60eaaed1a3b	branch-master.create	2026-09-25 14:48:04.8624+02
9e65f245-8c82-4210-ba70-e14fdc777612	3587588d-8864-4458-8bc9-a60eaaed1a3b	branch-master.delete	2026-09-25 14:48:04.8624+02
df2b2076-7947-47f9-921f-b01ee0b67ade	3587588d-8864-4458-8bc9-a60eaaed1a3b	branch-master.edit	2026-09-25 14:48:04.8624+02
f560e687-6d52-450a-bf94-1662dd7d3e04	3587588d-8864-4458-8bc9-a60eaaed1a3b	branch-master.read	2026-09-25 14:48:04.8624+02
155cbd4d-65f3-4aa2-a802-caa2faf199c6	3587588d-8864-4458-8bc9-a60eaaed1a3b	branches.approve	2026-09-25 14:48:04.8624+02
297eb036-c20d-4e45-bf07-7bddf0847cd9	3587588d-8864-4458-8bc9-a60eaaed1a3b	branches.create	2026-09-25 14:48:04.8624+02
3de3d356-2372-4435-82d6-e8a07c08f904	3587588d-8864-4458-8bc9-a60eaaed1a3b	branches.delete	2026-09-25 14:48:04.8624+02
aa7adbbf-0a00-495d-93a7-8add0b597fa6	3587588d-8864-4458-8bc9-a60eaaed1a3b	branches.edit	2026-09-25 14:48:04.8624+02
5b5755b5-4db0-408c-b0f3-0aacd9314fb9	3587588d-8864-4458-8bc9-a60eaaed1a3b	branches.read	2026-09-25 14:48:04.8624+02
d9e0c18f-b254-4dd1-ba7a-3c91462b4fee	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-receipt.approve	2026-09-25 14:48:04.8624+02
40a0488c-6530-4475-bdba-0a80cca6b3d3	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-receipt.create	2026-09-25 14:48:04.8624+02
74b750cf-dd40-40bf-b900-167ce30db7f0	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-receipt.delete	2026-09-25 14:48:04.8624+02
a2bc2cd2-eefb-4547-8a6d-9ca2efaf1ea4	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-receipt.edit	2026-09-25 14:48:04.8624+02
42707979-d03a-470a-bd12-6f0a1ab44be6	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-receipt.read	2026-09-25 14:48:04.8624+02
1f6e08f7-9bfa-4949-9a04-a3de2702f4c1	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-statement.approve	2026-09-25 14:48:04.8624+02
7c271515-2b06-41aa-95e0-fd10d636e0c1	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-statement.create	2026-09-25 14:48:04.8624+02
3f27a870-e347-4b26-9f1e-55ed3c80fbe8	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-statement.delete	2026-09-25 14:48:04.8624+02
79da9e1f-769f-480d-bd14-d0b859da6eef	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-statement.edit	2026-09-25 14:48:04.8624+02
dad7fcc8-cb6c-4429-8c6b-588e265fc1ea	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer-statement.read	2026-09-25 14:48:04.8624+02
08a74000-5e04-4ba3-adc1-4b50c65ff60a	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer.approve	2026-09-25 14:48:04.8624+02
c08c0c23-e8d6-4f0f-96a5-87e4aef090fb	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer.create	2026-09-25 14:48:04.8624+02
6d338013-04ac-4382-b00c-de4c75a79260	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer.delete	2026-09-25 14:48:04.8624+02
fce04fef-9ea2-4747-8474-8e9dec9b4196	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer.edit	2026-09-25 14:48:04.8624+02
879b79c7-ca77-4234-94d9-f852a4f74c99	3587588d-8864-4458-8bc9-a60eaaed1a3b	customer.read	2026-09-25 14:48:04.8624+02
dd0fae67-948b-433a-a486-01f2d8858086	3587588d-8864-4458-8bc9-a60eaaed1a3b	dashboard.approve	2026-09-25 14:48:04.8624+02
63aca64e-5a35-456b-9d0f-3754bd10d85a	3587588d-8864-4458-8bc9-a60eaaed1a3b	dashboard.create	2026-09-25 14:48:04.8624+02
2dc467bd-626e-404a-b58c-d067c2566a4d	3587588d-8864-4458-8bc9-a60eaaed1a3b	dashboard.delete	2026-09-25 14:48:04.8624+02
3e23896f-1023-4de4-950e-a5160155c1ea	3587588d-8864-4458-8bc9-a60eaaed1a3b	dashboard.edit	2026-09-25 14:48:04.8624+02
92820491-c44b-478a-88f6-2a13fac4ac7f	3587588d-8864-4458-8bc9-a60eaaed1a3b	dashboard.read	2026-09-25 14:48:04.8624+02
c2274acf-85ca-4e8d-941e-719fe4dd608c	3587588d-8864-4458-8bc9-a60eaaed1a3b	gunnybag.approve	2026-09-25 14:48:04.8624+02
be1a6c5e-eab2-4c01-9b9d-3525f6cfea14	3587588d-8864-4458-8bc9-a60eaaed1a3b	gunnybag.create	2026-09-25 14:48:04.8624+02
c3b7a4e8-54b8-42bf-b1af-96fdd2c5a488	3587588d-8864-4458-8bc9-a60eaaed1a3b	gunnybag.delete	2026-09-25 14:48:04.8624+02
5867de14-b517-4e9e-ac0b-df2ce4f8e4e4	3587588d-8864-4458-8bc9-a60eaaed1a3b	gunnybag.edit	2026-09-25 14:48:04.8624+02
9215ffb8-2f2b-44b0-a9ec-324466d84372	3587588d-8864-4458-8bc9-a60eaaed1a3b	gunnybag.read	2026-09-25 14:48:04.8624+02
2b2b71f4-b333-4f44-904c-b230f9ebfa36	3587588d-8864-4458-8bc9-a60eaaed1a3b	item.approve	2026-09-25 14:48:04.8624+02
cc0d6310-4d26-4363-95f0-e096acd282e3	3587588d-8864-4458-8bc9-a60eaaed1a3b	item.create	2026-09-25 14:48:04.8624+02
258e1134-786f-4e34-9cf8-2ebf9ce6e07b	3587588d-8864-4458-8bc9-a60eaaed1a3b	item.delete	2026-09-25 14:48:04.8624+02
20bab7bc-ae80-4301-a323-6f5fa8c8c2d0	3587588d-8864-4458-8bc9-a60eaaed1a3b	item.edit	2026-09-25 14:48:04.8624+02
7df5bb40-db69-4b84-87ca-323357103809	3587588d-8864-4458-8bc9-a60eaaed1a3b	item.read	2026-09-25 14:48:04.8624+02
81930c92-2dcd-4cb3-b097-61b7f56e773b	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance-report.approve	2026-09-25 14:48:04.8624+02
1fec61a7-9d4c-4c82-b0f2-744160f5f469	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance-report.create	2026-09-25 14:48:04.8624+02
8198064b-4e58-4b72-bc10-4b36c63d8478	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance-report.delete	2026-09-25 14:48:04.8624+02
8546c4cc-4b5b-4ab8-9261-a80201c2c901	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance-report.edit	2026-09-25 14:48:04.8624+02
1da68005-b4b7-4909-8ed3-8d7f33a1d000	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance-report.read	2026-09-25 14:48:04.8624+02
45107fde-b78e-4b09-bf1a-491de15f20c9	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance.approve	2026-09-25 14:48:04.8624+02
739eac29-9e4f-47d7-bcf6-fc68388ae806	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance.create	2026-09-25 14:48:04.8624+02
a56c7065-b131-459e-a9e4-259744887dc7	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance.delete	2026-09-25 14:48:04.8624+02
4766adb4-c2f7-4674-bde2-8315d4c83473	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance.edit	2026-09-25 14:48:04.8624+02
b2e48b04-d09e-4faf-af94-e507362bfd04	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour-attendance.read	2026-09-25 14:48:04.8624+02
59ae874e-49fb-4485-baf4-57e5adccd6d6	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour.approve	2026-09-25 14:48:04.8624+02
0e1b8cbe-0181-40bb-b02e-4a1cc88d18ce	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour.create	2026-09-25 14:48:04.8624+02
5a0e604b-c7a6-4fed-8a04-4ba16e8f6e72	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour.delete	2026-09-25 14:48:04.8624+02
81ce1004-fcf3-47bb-98ea-7580e4f38b09	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour.edit	2026-09-25 14:48:04.8624+02
931bd1bd-0e77-49c9-80e7-ad1c292bcc1f	3587588d-8864-4458-8bc9-a60eaaed1a3b	labour.read	2026-09-25 14:48:04.8624+02
15365def-8146-4f00-ae19-98261a436f0a	3587588d-8864-4458-8bc9-a60eaaed1a3b	loading-dispatch.approve	2026-09-25 14:48:04.8624+02
33b8ea26-56e4-4f94-981f-4d2bcfd2cdf6	3587588d-8864-4458-8bc9-a60eaaed1a3b	loading-dispatch.create	2026-09-25 14:48:04.8624+02
881b2137-ca45-41b2-88ee-a3346e9d9850	3587588d-8864-4458-8bc9-a60eaaed1a3b	loading-dispatch.delete	2026-09-25 14:48:04.8624+02
9a36d7b6-add6-4cf1-b04c-fd4d6f107f7f	3587588d-8864-4458-8bc9-a60eaaed1a3b	loading-dispatch.edit	2026-09-25 14:48:04.8624+02
74107657-beee-40cc-a47a-80799ac53e33	3587588d-8864-4458-8bc9-a60eaaed1a3b	loading-dispatch.read	2026-09-25 14:48:04.8624+02
2d37e16b-7374-456d-991f-4ac2b2002359	3587588d-8864-4458-8bc9-a60eaaed1a3b	organization.approve	2026-09-25 14:48:04.8624+02
b19801c3-3941-40a6-8ede-55c134bb8e0f	3587588d-8864-4458-8bc9-a60eaaed1a3b	organization.create	2026-09-25 14:48:04.8624+02
3615fdf4-d3a4-4bb2-a169-e77202abfc8f	3587588d-8864-4458-8bc9-a60eaaed1a3b	organization.delete	2026-09-25 14:48:04.8624+02
ff6866fb-89af-485e-8c53-258658945b13	3587588d-8864-4458-8bc9-a60eaaed1a3b	organization.edit	2026-09-25 14:48:04.8624+02
2c6ffabd-8a36-4ac9-b0a7-353e25789edd	3587588d-8864-4458-8bc9-a60eaaed1a3b	organization.read	2026-09-25 14:48:04.8624+02
967b67df-1f16-4482-aa1a-9cf16d2f5051	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.approve	2026-09-25 14:48:04.8624+02
9f246667-052d-448f-a653-4d85599b26b6	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.create	2026-09-25 14:48:04.8624+02
f553423f-9a40-42d1-bf50-e0df66be3ea5	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.delete	2026-09-25 14:48:04.8624+02
886364fe-3dd2-4c4d-b87e-ce60d8a53283	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.edit	2026-09-25 14:48:04.8624+02
e1e5498c-8d9a-4a5d-a204-0bc1c736edff	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.read	2026-09-25 14:48:04.8624+02
1e096f8f-4a6c-45ad-96a7-6511219696ca	3587588d-8864-4458-8bc9-a60eaaed1a3b	pending-dispatch.approve	2026-09-25 14:48:04.8624+02
9216b012-bae3-401e-8b34-b188ef6fac80	3587588d-8864-4458-8bc9-a60eaaed1a3b	pending-dispatch.create	2026-09-25 14:48:04.8624+02
6f65a062-e1fd-4a4d-9f11-773465cdd7e4	3587588d-8864-4458-8bc9-a60eaaed1a3b	pending-dispatch.delete	2026-09-25 14:48:04.8624+02
68abd55e-2591-4937-845e-343399a3ae68	3587588d-8864-4458-8bc9-a60eaaed1a3b	pending-dispatch.edit	2026-09-25 14:48:04.8624+02
466bf365-ca76-4685-84d1-cabcb778c85a	3587588d-8864-4458-8bc9-a60eaaed1a3b	pending-dispatch.read	2026-09-25 14:48:04.8624+02
608299b4-f7b6-40af-8d8e-bca2b5e946f2	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-invoice.approve	2026-09-25 14:48:04.8624+02
cd4d6a12-3049-4aa1-9272-3f523c9bc065	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-invoice.create	2026-09-25 14:48:04.8624+02
3f071691-287d-4002-9e6b-61c57e37f3d9	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-invoice.delete	2026-09-25 14:48:04.8624+02
d7b14431-b751-4318-ada9-b8fc03e1a385	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-invoice.edit	2026-09-25 14:48:04.8624+02
4887c313-488b-4938-8b6c-fc5e6412ed37	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-invoice.read	2026-09-25 14:48:04.8624+02
9e4a47ab-897b-4678-87d8-4aeedb86ef68	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-order.approve	2026-09-25 14:48:04.8624+02
f4ef2767-e244-409c-9190-0e2270bcea82	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-order.create	2026-09-25 14:48:04.8624+02
0b95851d-5730-4f6c-9659-641f9c0a68f8	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-order.delete	2026-09-25 14:48:04.8624+02
3661b168-fbd1-40ea-8ef4-24b212cbf772	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-order.edit	2026-09-25 14:48:04.8624+02
838ef007-bef5-428e-8b95-7f295691cab2	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-order.read	2026-09-25 14:48:04.8624+02
714f0ebb-50e1-410d-afee-166e5a1bc7f4	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-register.approve	2026-09-25 14:48:04.8624+02
23595772-a8fd-494b-bca7-75bc2d2c0272	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-register.create	2026-09-25 14:48:04.8624+02
a4d7572d-262d-4670-b101-b1350226cf39	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-register.delete	2026-09-25 14:48:04.8624+02
166a7989-dbc7-4c5c-a4c4-dfe1c74491b7	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-register.edit	2026-09-25 14:48:04.8624+02
5e67f352-82d5-4472-92bb-fa54ebd193e9	3587588d-8864-4458-8bc9-a60eaaed1a3b	purchase-register.read	2026-09-25 14:48:04.8624+02
ba69203b-300a-4efd-95f4-4254915a6593	3587588d-8864-4458-8bc9-a60eaaed1a3b	roles.approve	2026-09-25 14:48:04.8624+02
d7a37bb2-f5ee-4f2a-8daa-b94b6fb78ffb	3587588d-8864-4458-8bc9-a60eaaed1a3b	roles.create	2026-09-25 14:48:04.8624+02
665a608d-4d0c-4940-a605-fb8a93c23881	3587588d-8864-4458-8bc9-a60eaaed1a3b	roles.delete	2026-09-25 14:48:04.8624+02
34fa8939-9d80-4e32-9497-954f873866b4	3587588d-8864-4458-8bc9-a60eaaed1a3b	roles.edit	2026-09-25 14:48:04.8624+02
aee6a337-f477-40b6-8442-17ca61abbc78	3587588d-8864-4458-8bc9-a60eaaed1a3b	roles.read	2026-09-25 14:48:04.8624+02
ee926b93-f6d4-47c5-92b6-c94b6dc1860f	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales-register.approve	2026-09-25 14:48:04.8624+02
ff778801-6e16-4196-9a33-a09d9f2b45d1	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales-register.create	2026-09-25 14:48:04.8624+02
e2d0f0cf-4b95-400c-acd3-a11fabbaeb5d	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales-register.delete	2026-09-25 14:48:04.8624+02
9eb039fc-11bf-4506-a3e3-2e33048f6369	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales-register.edit	2026-09-25 14:48:04.8624+02
3e835261-6192-4f61-bdcb-8f05063c17d5	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales-register.read	2026-09-25 14:48:04.8624+02
69f40633-5ffb-48e9-82a4-ad1e44adacc5	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales.approve	2026-09-25 14:48:04.8624+02
3ea38edf-521e-4589-831d-f657e2c02337	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales.create	2026-09-25 14:48:04.8624+02
9ba779fc-0f9e-409e-8147-efd65d724daf	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales.delete	2026-09-25 14:48:04.8624+02
da450800-56e2-42a5-a94f-d1b624617655	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales.edit	2026-09-25 14:48:04.8624+02
8c24d7cc-f2e8-4a43-a9a0-f90fce2d2c08	3587588d-8864-4458-8bc9-a60eaaed1a3b	sales.read	2026-09-25 14:48:04.8624+02
cd697e7a-6cd8-4ed8-8fc7-e713b969234d	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-payment.approve	2026-09-25 14:48:04.8624+02
639bb9c3-f972-4c6f-b91e-84f2335f1d44	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-payment.create	2026-09-25 14:48:04.8624+02
aec63a80-541c-45d6-a634-a9ffc3701194	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-payment.delete	2026-09-25 14:48:04.8624+02
3790964f-9680-4bfc-870a-998a4280f938	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-payment.edit	2026-09-25 14:48:04.8624+02
412f31d9-e04e-4412-bbf5-8322cbb1b907	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-payment.read	2026-09-25 14:48:04.8624+02
78c73b57-efc2-45dd-9e48-97113a5f1468	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-statement.approve	2026-09-25 14:48:04.8624+02
b7cf1be4-c88a-406b-8c23-846435697b0d	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-statement.create	2026-09-25 14:48:04.8624+02
1b3267cd-5c3d-416e-b835-2f2092bad531	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-statement.delete	2026-09-25 14:48:04.8624+02
f95dda44-7ba9-4a85-a532-8f2cc0032489	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-statement.edit	2026-09-25 14:48:04.8624+02
5afe96be-7b6c-4871-b24a-1623e7665d21	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier-statement.read	2026-09-25 14:48:04.8624+02
f6d21006-2a11-41fc-aced-3fd3c0fece46	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier.approve	2026-09-25 14:48:04.8624+02
bef6405d-9534-4db6-9a94-2ec90c10ab7d	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier.create	2026-09-25 14:48:04.8624+02
ef4ed06a-b8df-4c1b-b13f-a55aacc8fcaf	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier.delete	2026-09-25 14:48:04.8624+02
3db79181-3a89-4dbe-ad31-f2a0d428f221	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier.edit	2026-09-25 14:48:04.8624+02
e2c1aab9-a8fd-4f98-91e3-ab66e7865a9f	3587588d-8864-4458-8bc9-a60eaaed1a3b	supplier.read	2026-09-25 14:48:04.8624+02
f863a67f-78e1-4b9c-8ecc-5d177afed844	3587588d-8864-4458-8bc9-a60eaaed1a3b	user-permission.approve	2026-09-25 14:48:04.8624+02
2b6e6905-16bd-4fd4-a71d-c63da450eae4	3587588d-8864-4458-8bc9-a60eaaed1a3b	user-permission.create	2026-09-25 14:48:04.8624+02
92383554-ce81-451a-af7f-df33c050d3e7	3587588d-8864-4458-8bc9-a60eaaed1a3b	user-permission.delete	2026-09-25 14:48:04.8624+02
a3153ca8-889f-4718-95da-d8cf133766e3	3587588d-8864-4458-8bc9-a60eaaed1a3b	user-permission.edit	2026-09-25 14:48:04.8624+02
4a5af6b6-4f89-48de-9fd1-1d85eb0e85c3	3587588d-8864-4458-8bc9-a60eaaed1a3b	user-permission.read	2026-09-25 14:48:04.8624+02
96b6d3c0-eed5-43f7-9dbb-2f6cd96776c9	3587588d-8864-4458-8bc9-a60eaaed1a3b	users.approve	2026-09-25 14:48:04.8624+02
a2163452-1a66-475e-af51-5f95efce93e6	3587588d-8864-4458-8bc9-a60eaaed1a3b	users.create	2026-09-25 14:48:04.8624+02
26f622e6-853f-4886-bdbb-a30404c62c7e	3587588d-8864-4458-8bc9-a60eaaed1a3b	users.delete	2026-09-25 14:48:04.8624+02
5f46d5cb-27a3-4e51-bc62-c80361abad11	3587588d-8864-4458-8bc9-a60eaaed1a3b	users.edit	2026-09-25 14:48:04.8624+02
b110e6a1-8758-4c4c-8554-d1cc9211cd4d	3587588d-8864-4458-8bc9-a60eaaed1a3b	users.read	2026-09-25 14:48:04.8624+02
2daf1718-0c55-41fa-af1b-3ce80242a3e0	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.read	2026-09-25 14:48:04.8624+02
399075e7-b158-493e-b044-13c3ba8a5b6b	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.create	2026-09-25 14:48:04.8624+02
471d58e6-22de-4c8e-a281-227ca719a7e6	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.edit	2026-09-25 14:48:04.8624+02
9a99c150-d11c-4d11-b935-343d5ab079cc	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.delete	2026-09-25 14:48:04.8624+02
964b22a5-3b43-4907-a4b5-1e599c926bdf	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.approve	2026-09-25 14:48:04.8624+02
9d4dfc30-bd1e-43ee-9224-d23fe6e91289	3587588d-8864-4458-8bc9-a60eaaed1a3b	profit-loss.print	2026-09-25 14:48:04.8624+02
29619f68-dfb5-4cb1-8d37-9d375a46d62f	3587588d-8864-4458-8bc9-a60eaaed1a3b	outstanding.print	2026-09-25 14:48:04.8624+02
b0510ad4-dbd8-45f1-bcd6-c8a9b1487516	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.read	2026-09-25 14:48:04.8624+02
422e7d3c-f94d-417e-830d-16c3d21c7903	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.create	2026-09-25 14:48:04.8624+02
577e106f-dbfa-4bec-9bd8-406da20be242	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.edit	2026-09-25 14:48:04.8624+02
8dc2cecc-e24a-4081-84bc-e98fc5ff8e71	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.delete	2026-09-25 14:48:04.8624+02
1cc55212-2ced-4d2f-9429-7e6d1c27c368	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.approve	2026-09-25 14:48:04.8624+02
01f3f4e4-71eb-4298-8eab-95822278adb6	3587588d-8864-4458-8bc9-a60eaaed1a3b	cash-bank-expense.print	2026-09-25 14:48:04.8624+02
72054b66-c7bd-45ac-afd4-cf6c124dfdc5	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.approve	2026-09-29 12:32:21.525545+02
c81989aa-8433-4e2c-a6f3-b3cada169f71	06b64a50-60d0-48c1-a502-981fcdba184b	dashboard.print	2026-09-29 12:32:21.525545+02
ef718e55-b1a9-458a-a876-e69115898407	06b64a50-60d0-48c1-a502-981fcdba184b	organization.read	2026-09-29 12:32:21.525545+02
4577e770-6441-42c0-9853-3415fd254b13	06b64a50-60d0-48c1-a502-981fcdba184b	organization.edit	2026-09-29 12:32:21.525545+02
854d57d8-bd72-48ea-b062-0d1403ebd68a	06b64a50-60d0-48c1-a502-981fcdba184b	organization.approve	2026-09-29 12:32:21.525545+02
3a28857f-14b4-461e-b19e-33437499df91	06b64a50-60d0-48c1-a502-981fcdba184b	organization.print	2026-09-29 12:32:21.525545+02
6c97327d-7334-4551-a22e-8603a4a5ac25	06b64a50-60d0-48c1-a502-981fcdba184b	item.read	2026-09-29 12:32:21.525545+02
9c8198a1-f2d3-4d61-a52a-468cc7abbecc	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.read	2026-09-29 12:32:21.525545+02
c7361fd4-e3f0-4385-badc-8a6d9c7d8645	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.read	2026-09-29 12:32:21.525545+02
db9efcab-9151-40be-957f-16aa09376924	06b64a50-60d0-48c1-a502-981fcdba184b	customer.read	2026-09-29 12:32:21.525545+02
42fc9e07-96e6-4bb9-8ad4-2e878ece057a	06b64a50-60d0-48c1-a502-981fcdba184b	labour.read	2026-09-29 12:32:21.525545+02
4f3bb5ca-d563-4a41-b71f-9d08d4af6c27	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.read	2026-09-29 12:32:21.525545+02
87fccbea-9eb6-416c-8101-85aa9c7f05e7	06b64a50-60d0-48c1-a502-981fcdba184b	roles.read	2026-09-29 12:32:21.525545+02
4a5fa88a-2a3b-4236-8fdf-0ef6a81075e5	06b64a50-60d0-48c1-a502-981fcdba184b	users.read	2026-09-29 12:32:21.525545+02
4f2d1281-d215-4f61-9598-9a5bf1766593	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.read	2026-09-29 12:32:21.525545+02
b495a0d8-16ce-4b7d-9c09-0881aa901106	06b64a50-60d0-48c1-a502-981fcdba184b	branches.read	2026-09-29 12:32:21.525545+02
e9627cd7-63b0-4b34-aae4-747c147c603d	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.read	2026-09-29 12:32:21.525545+02
e7a237d4-8f67-45ba-a78e-23dd6f9d2ad1	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.read	2026-09-29 12:32:21.525545+02
0c5e2c91-6dd6-4c2f-b6d2-d6254fb3fcd0	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.read	2026-09-29 12:32:21.525545+02
de33b745-2e18-4dfb-8a26-890ec0417452	06b64a50-60d0-48c1-a502-981fcdba184b	sales.read	2026-09-29 12:32:21.525545+02
af48c793-e9dd-4592-a940-ff3dd8af2cc6	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.read	2026-09-29 12:32:21.525545+02
4eace941-2ec3-47f1-b50c-c54ec5c23167	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.read	2026-09-29 12:32:21.525545+02
0014a8cd-36f3-444a-bab6-56627170abc8	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.read	2026-09-29 12:32:21.525545+02
a58ff8c8-b134-4131-9be4-e15e4ce44047	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.read	2026-09-29 12:32:21.525545+02
6ff50a3b-5949-4150-9498-8174025b4644	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.read	2026-09-29 12:32:21.525545+02
835232c4-6a57-4713-96bf-cf0ece393f3d	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.read	2026-09-29 12:32:21.525545+02
6dc2fbdf-a53a-4b71-bd1f-9a0217022c58	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.read	2026-09-29 12:32:21.525545+02
caa4e372-d44c-4adc-bd9c-d20ab2487775	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.read	2026-09-29 12:32:21.525545+02
f34c7b7c-74c6-4cf1-b6b6-5150e928e531	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.read	2026-09-29 12:32:21.525545+02
5d01cb63-ef30-412c-89c9-2596b5122343	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.read	2026-09-29 12:32:21.525545+02
3d965ccd-8fb9-4c88-bcce-7df325bf7515	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.read	2026-09-29 12:32:21.525545+02
636acce7-9480-4a04-88df-fb710423fecc	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.read	2026-09-29 12:32:21.525545+02
0b8151af-6ddd-4301-8857-2c0f3ee0594a	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.read	2026-09-29 12:32:21.525545+02
3d41490b-9f9e-4bb0-934d-7abdd08f99fe	06b64a50-60d0-48c1-a502-981fcdba184b	item.edit	2026-09-29 12:32:21.525545+02
434f69eb-aa2d-4a40-a382-e43b5855cfdf	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.edit	2026-09-29 12:32:21.525545+02
98026f32-778f-4c02-86da-8d9e50ea9d0d	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.edit	2026-09-29 12:32:21.525545+02
84195719-896e-4dd4-a19f-4418ecb4f05f	06b64a50-60d0-48c1-a502-981fcdba184b	customer.edit	2026-09-29 12:32:21.525545+02
0f3802e3-ffed-4dcc-933d-a7c6d3d07e7d	06b64a50-60d0-48c1-a502-981fcdba184b	labour.edit	2026-09-29 12:32:21.525545+02
39a6193c-2f52-4300-9b26-9196741f97b7	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.edit	2026-09-29 12:32:21.525545+02
3e98ab5b-fdb0-47d9-9a38-5bb302d57268	06b64a50-60d0-48c1-a502-981fcdba184b	roles.edit	2026-09-29 12:32:21.525545+02
1b77c260-fb2d-4409-a671-40f597c47cf5	06b64a50-60d0-48c1-a502-981fcdba184b	users.edit	2026-09-29 12:32:21.525545+02
91faa874-2ad2-461a-a84e-490fb8259dd7	06b64a50-60d0-48c1-a502-981fcdba184b	user-permission.edit	2026-09-29 12:32:21.525545+02
4a231e62-f619-4b25-b71d-e7a749860f33	06b64a50-60d0-48c1-a502-981fcdba184b	branches.edit	2026-09-29 12:32:21.525545+02
87a57aa9-f3c5-4d4f-a800-84ce6a00abc5	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.edit	2026-09-29 12:32:21.525545+02
60c6b351-8000-4a51-b1e3-1e5628424fee	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.edit	2026-09-29 12:32:21.525545+02
835cc43a-66ed-4a6c-9b12-a02ad82ca716	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.edit	2026-09-29 12:32:21.525545+02
eae65806-21e7-41d3-8920-453b4134df2c	06b64a50-60d0-48c1-a502-981fcdba184b	sales.edit	2026-09-29 12:32:21.525545+02
0cf79b73-df58-4b07-833a-d6e73ca38acb	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.edit	2026-09-29 12:32:21.525545+02
18984ed2-714d-4251-b3eb-f1ac9cf05c66	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.edit	2026-09-29 12:32:21.525545+02
67163708-f428-4dd1-8693-5994c309c55c	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.edit	2026-09-29 12:32:21.525545+02
05e5ab6a-53c0-46b9-8d3f-cd8d56f6642b	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance.edit	2026-09-29 12:32:21.525545+02
4c9722c2-81da-4f05-86c7-e7164d04ef0f	06b64a50-60d0-48c1-a502-981fcdba184b	cash-bank-expense.edit	2026-09-29 12:32:21.525545+02
4ef87ed5-f804-44f6-83e7-23be9b27e89e	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-register.edit	2026-09-29 12:32:21.525545+02
611e9a95-bfce-48e5-a47e-bce3dd9debb9	06b64a50-60d0-48c1-a502-981fcdba184b	sales-register.edit	2026-09-29 12:32:21.525545+02
e7c13932-7291-4d34-8323-fa3525ef184f	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-statement.edit	2026-09-29 12:32:21.525545+02
a262f12d-7b59-4833-91f0-d6d52cf977fd	06b64a50-60d0-48c1-a502-981fcdba184b	customer-statement.edit	2026-09-29 12:32:21.525545+02
e6752072-bae9-4c1d-8cea-33e3e654f348	06b64a50-60d0-48c1-a502-981fcdba184b	labour-attendance-report.edit	2026-09-29 12:32:21.525545+02
e75efdd9-8991-4365-8319-3e13c2b596a6	06b64a50-60d0-48c1-a502-981fcdba184b	pending-dispatch.edit	2026-09-29 12:32:21.525545+02
74eaf20e-8d2d-48da-823c-9ee3fbaa5efc	06b64a50-60d0-48c1-a502-981fcdba184b	profit-loss.edit	2026-09-29 12:32:21.525545+02
b89c5201-90a4-45b2-a97c-7d88a3345e5b	06b64a50-60d0-48c1-a502-981fcdba184b	outstanding.edit	2026-09-29 12:32:21.525545+02
03dd1f8e-4aab-4601-9bf7-0eb919c5512c	06b64a50-60d0-48c1-a502-981fcdba184b	item.approve	2026-09-29 12:32:21.525545+02
0fa7e0ca-02c9-410f-9a27-63a1e2c400cb	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.approve	2026-09-29 12:32:21.525545+02
7020e8de-402d-4a3a-b7e8-99fb059344b3	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.approve	2026-09-29 12:32:21.525545+02
584a2664-56df-4c9e-856e-0d4085662447	06b64a50-60d0-48c1-a502-981fcdba184b	customer.approve	2026-09-29 12:32:21.525545+02
e17e52a2-4be3-4057-a0bf-f6211b4dc7e6	06b64a50-60d0-48c1-a502-981fcdba184b	labour.approve	2026-09-29 12:32:21.525545+02
43ee2d40-aaec-4450-ad16-5f3cb42be47c	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.approve	2026-09-29 12:32:21.525545+02
8d5042bf-4e30-4912-8034-169281bc75fa	06b64a50-60d0-48c1-a502-981fcdba184b	roles.approve	2026-09-29 12:32:21.525545+02
b0c207e8-1d3a-4196-a8f3-45ae92a71f4c	06b64a50-60d0-48c1-a502-981fcdba184b	users.approve	2026-09-29 12:32:21.525545+02
34226d90-0518-4bd7-a335-528dc9502346	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.approve	2026-09-29 12:32:21.525545+02
db4ca100-90eb-4d31-9f3c-e107a8eadd69	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.approve	2026-09-29 12:32:21.525545+02
7b5cbad7-e2b8-4562-8fa2-3ca23fab6b53	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.approve	2026-09-29 12:32:21.525545+02
d53b3359-746a-45e7-a8f8-a94fc8c45ad8	06b64a50-60d0-48c1-a502-981fcdba184b	sales.approve	2026-09-29 12:32:21.525545+02
d636aa81-18bd-497b-bf27-7f815063d8cc	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.approve	2026-09-29 12:32:21.525545+02
b06d9537-8cfc-4c46-b5e3-5f9fe83f9fac	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.approve	2026-09-29 12:32:21.525545+02
6dd6ed03-04fa-431b-ad43-37d84dcf9751	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.approve	2026-09-29 12:32:21.525545+02
c1bca942-9a59-4c06-a665-64d8ff92b96a	06b64a50-60d0-48c1-a502-981fcdba184b	item.print	2026-09-29 12:32:21.525545+02
d0275078-4e9e-4480-af42-d945fee2b480	06b64a50-60d0-48c1-a502-981fcdba184b	gunnybag.print	2026-09-29 12:32:21.525545+02
320aef4d-0a2d-4f96-b4e7-2debd88fbf60	06b64a50-60d0-48c1-a502-981fcdba184b	supplier.print	2026-09-29 12:32:21.525545+02
45f32491-b27a-468f-b3bc-dca40a9aeb03	06b64a50-60d0-48c1-a502-981fcdba184b	customer.print	2026-09-29 12:32:21.525545+02
816fd794-57fa-4e29-a56f-915f7e7a2a5c	06b64a50-60d0-48c1-a502-981fcdba184b	labour.print	2026-09-29 12:32:21.525545+02
4cb0ce05-cbf5-48de-9350-a30572acdad5	06b64a50-60d0-48c1-a502-981fcdba184b	bagpurchase.print	2026-09-29 12:32:21.525545+02
eff3dfc0-ffe1-41cf-9854-fdf4146adcf9	06b64a50-60d0-48c1-a502-981fcdba184b	roles.print	2026-09-29 12:32:21.525545+02
a6cd64c5-a27f-4443-8089-7e95b413d6a0	06b64a50-60d0-48c1-a502-981fcdba184b	users.print	2026-09-29 12:32:21.525545+02
5aecd979-5e17-4767-893b-48d235b7f526	06b64a50-60d0-48c1-a502-981fcdba184b	branch-master.print	2026-09-29 12:32:21.525545+02
6616c88c-af51-411c-8bf1-0ee8304ef75d	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-order.print	2026-09-29 12:32:21.525545+02
a8a387f3-b904-4b0d-a8f0-d6d1fe6c92f7	06b64a50-60d0-48c1-a502-981fcdba184b	purchase-invoice.print	2026-09-29 12:32:21.525545+02
f25cb8f7-6962-4b8b-b323-10f25f47c218	06b64a50-60d0-48c1-a502-981fcdba184b	sales.print	2026-09-29 12:32:21.525545+02
05029540-9e38-4a60-9756-f13071c23522	06b64a50-60d0-48c1-a502-981fcdba184b	loading-dispatch.print	2026-09-29 12:32:21.525545+02
2e2fd164-aa60-44ab-9ec2-85758ce2a14b	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.delete	2026-09-29 12:15:10.959745+02
a7ae2a8e-dbbe-4367-9c62-40ab7b5e5bcc	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.approve	2026-09-29 12:15:10.959745+02
5ec00e48-b794-4d2b-9583-d0a88c6f5908	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-payment.print	2026-09-29 12:15:10.959745+02
049a13d0-9221-42c6-a4c1-5c9a8783c0b0	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.read	2026-09-29 12:15:10.959745+02
26f2c117-6ff8-4b76-8203-e64f1a8e3b0a	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.create	2026-09-29 12:15:10.959745+02
6b99373c-6fce-4c78-b7ad-40cc91650f36	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.edit	2026-09-29 12:15:10.959745+02
9a0187f4-40de-4453-b01f-c20a07a9febb	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.delete	2026-09-29 12:15:10.959745+02
b2d7fbff-5a1c-480e-9cc6-3112e2b347fc	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.approve	2026-09-29 12:15:10.959745+02
006a98d7-af6a-4ee9-9269-f177cc51c6ea	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance.print	2026-09-29 12:15:10.959745+02
b7bb77aa-4a5b-43ba-8589-46f1300dba4e	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.read	2026-09-29 12:15:10.959745+02
412df0e9-5acf-407e-86bf-c898617d6b1f	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.create	2026-09-29 12:15:10.959745+02
b364e5de-afe5-4e37-90e3-1da12aca1519	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.edit	2026-09-29 12:15:10.959745+02
a395995d-08d2-4b30-9dd8-bbf0560cd17e	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.delete	2026-09-29 12:15:10.959745+02
03b0d19c-6419-4c22-a71c-293f916f4854	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.approve	2026-09-29 12:15:10.959745+02
c09fcec5-da5e-4ef0-b8c5-b610db40b801	a93abf11-3b7b-4a73-9a4d-487c9240341c	cash-bank-expense.print	2026-09-29 12:15:10.959745+02
79d7c6be-ec4b-4df1-b6d1-d435cff584c4	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.read	2026-09-29 12:15:10.959745+02
d8b6fda0-abe4-46cf-b898-f7d7b4e0faeb	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.create	2026-09-29 12:15:10.959745+02
8290a705-0bc6-46f7-855c-ba23fcdc303c	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.edit	2026-09-29 12:15:10.959745+02
19f498fb-950a-4de8-903b-73818d029906	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.delete	2026-09-29 12:15:10.959745+02
7145cd2c-3cb3-4df4-b203-5f312f3bbe1f	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.approve	2026-09-29 12:15:10.959745+02
28335d4f-574b-488a-981a-cf48226769d1	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-register.print	2026-09-29 12:15:10.959745+02
cd1a8ee4-e371-4444-8e47-9eb4f76b7b62	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.read	2026-09-29 12:15:10.959745+02
ce5f9f1e-7d9b-4a63-b932-c1a9bc413cbe	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.create	2026-09-29 12:15:10.959745+02
778c72a6-6785-452e-be33-f6a4c4925cbe	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.edit	2026-09-29 12:15:10.959745+02
001a6879-84ab-4301-a38a-864623018d26	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.delete	2026-09-29 12:15:10.959745+02
de087a77-0b96-4ba5-9f6b-66faf14f26d3	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.approve	2026-09-29 12:15:10.959745+02
04fe0582-1cdf-4fc6-91a0-b88f66f023b3	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales-register.print	2026-09-29 12:15:10.959745+02
bbd35f3e-b4df-4c1c-a292-96a3a49a0e0b	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.read	2026-09-29 12:15:10.959745+02
6d24068f-bf85-4718-80d1-24ac21d93111	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.create	2026-09-29 12:15:10.959745+02
6998d8da-599f-480e-b547-fc7f0d142812	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.edit	2026-09-29 12:15:10.959745+02
dbb5ba6d-cd29-45c0-a2fa-85f1ff8490f7	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.delete	2026-09-29 12:15:10.959745+02
c37cfe73-fbe4-447f-b43a-748cc3f31c73	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.approve	2026-09-29 12:15:10.959745+02
9b963663-23e7-43df-a6e6-59ae1ad20e25	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier-statement.print	2026-09-29 12:15:10.959745+02
d29b88e3-837e-488e-ac65-60985e543d34	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.read	2026-09-29 12:15:10.959745+02
a7c4fe95-0344-4f4b-aca0-f181b37948ee	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.create	2026-09-29 12:15:10.959745+02
78f39691-094f-4092-936a-d2ddf47168c2	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.edit	2026-09-29 12:15:10.959745+02
3dae9dca-d700-45b3-86ee-0cf8ca4e6620	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.delete	2026-09-29 12:15:10.959745+02
86af7206-4af4-40d3-b241-887c5ad0220b	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.approve	2026-09-29 12:15:10.959745+02
d5b76c81-6beb-4fa7-a2d4-c86190c1d930	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer-statement.print	2026-09-29 12:15:10.959745+02
5b059939-4a5e-4f4a-b721-b9a063a582eb	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.read	2026-09-29 12:15:10.959745+02
bd438e58-3010-4330-9ac4-a6ffedae0b54	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.create	2026-09-29 12:15:10.959745+02
06447dcd-cab1-4787-891f-788bd636c120	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.edit	2026-09-29 12:15:10.959745+02
dd41fd04-a1cd-4244-b975-f40ff08030d3	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.delete	2026-09-29 12:15:10.959745+02
b6e72684-293b-4214-a513-cf52f32acabc	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.approve	2026-09-29 12:15:10.959745+02
925e5a4e-07e2-4367-852a-72b91036d22c	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour-attendance-report.print	2026-09-29 12:15:10.959745+02
640cf739-a192-40fc-8eb2-831858a66569	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.read	2026-09-29 12:15:10.959745+02
f3d81e62-cf74-4c15-ac78-de351a32c71e	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.create	2026-09-29 12:15:10.959745+02
e4ccdcfe-313a-42a1-997f-db3af72f3f83	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.edit	2026-09-29 12:15:10.959745+02
267c05e5-ffec-4bf0-9f42-2a942825f412	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.delete	2026-09-29 12:15:10.959745+02
2710d7a3-ea70-49d1-bd13-bfe43583aca7	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.approve	2026-09-29 12:15:10.959745+02
f4ff588d-d27c-4441-817e-770bdd528ef3	a93abf11-3b7b-4a73-9a4d-487c9240341c	pending-dispatch.print	2026-09-29 12:15:10.959745+02
a32662f4-f83e-42e5-b8c5-e0877b44d682	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.read	2026-09-29 12:15:10.959745+02
24514b2c-d46b-42e1-88c8-af796ffe4b74	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.create	2026-09-29 12:15:10.959745+02
e0cc66b7-a29f-4fa1-abfc-3484e5ec21bb	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.edit	2026-09-29 12:15:10.959745+02
53e01abc-d6f1-4868-91c3-e5dc54876387	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.delete	2026-09-29 12:15:10.959745+02
399a8d23-f496-4b9b-967c-a8b1a564827d	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.approve	2026-09-29 12:15:10.959745+02
52fac352-a9e2-40a9-ab0d-a6cf6f3d5aa5	a93abf11-3b7b-4a73-9a4d-487c9240341c	profit-loss.print	2026-09-29 12:15:10.959745+02
32bdd671-f0a2-40f3-bcdc-18924917690c	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.read	2026-09-29 12:15:10.959745+02
d7e52cab-ca96-45e2-af0e-1a3fbf935169	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.create	2026-09-29 12:15:10.959745+02
2e29fe9e-3ebf-43f4-8a6e-cc6bf78e4501	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.edit	2026-09-29 12:15:10.959745+02
aa2e4ba2-33d5-4c3a-8289-572e6eebe39e	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.delete	2026-09-29 12:15:10.959745+02
663887c0-544d-4add-92c4-9f7bbb3d16a3	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.approve	2026-09-29 12:15:10.959745+02
229e13a6-ee6b-4979-8f8c-396ff05d7100	a93abf11-3b7b-4a73-9a4d-487c9240341c	outstanding.print	2026-09-29 12:15:10.959745+02
b556a929-0202-4890-9732-79877baf9e6e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.read	2026-09-29 12:17:36.111072+02
c44c6a88-439e-407e-9efe-d2fdb0203791	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.create	2026-09-29 12:17:36.111072+02
ba1d5442-1d52-433d-8a65-f50dd12dc284	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.edit	2026-09-29 12:17:36.111072+02
94f1fdfb-7c33-42be-b449-5706b7f441a9	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.delete	2026-09-29 12:17:36.111072+02
2a0ac667-d4a0-4106-8e41-3bea8481ab7e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.approve	2026-09-29 12:17:36.111072+02
fe78b00b-0990-44e5-81d9-70d43e969a6f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	dashboard.print	2026-09-29 12:17:36.111072+02
4e570c02-3031-4b80-be07-61afd6638744	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.read	2026-09-29 12:17:36.111072+02
1ec4d8cb-4a93-4888-84f5-99bbabc2674c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.create	2026-09-29 12:17:36.111072+02
b8f27aba-3ed8-45ae-a2ec-0796c6884f60	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.edit	2026-09-29 12:17:36.111072+02
a360850d-4a44-406e-90d9-41cb137f33a6	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.delete	2026-09-29 12:17:36.111072+02
c270a40c-34af-41f1-ab46-0f27790116f2	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.approve	2026-09-29 12:17:36.111072+02
4e2a7545-2abb-4ddf-8cf5-eba231b00730	884e0a64-92b0-4444-85a5-c3e01b5b2b42	organization.print	2026-09-29 12:17:36.111072+02
b17b360a-3bc1-451f-a684-30db3c9fe67d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.read	2026-09-29 12:17:36.111072+02
47e69b20-1cbd-42d8-be8d-e50d4abde7ad	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.create	2026-09-29 12:17:36.111072+02
061182d6-1cdd-4d1a-95c7-71f106e10f4f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.edit	2026-09-29 12:17:36.111072+02
c7d6b4fb-ab52-43fe-a1ec-a3ee9239d171	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.delete	2026-09-29 12:17:36.111072+02
851c215b-3cb7-4d6a-84ef-2cf82c18e823	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.approve	2026-09-29 12:17:36.111072+02
502e8808-6b7b-4135-9c25-2439353a0c10	884e0a64-92b0-4444-85a5-c3e01b5b2b42	item.print	2026-09-29 12:17:36.111072+02
d55c50fa-9a5a-4d46-a018-131e3876afa7	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.read	2026-09-29 12:17:36.111072+02
acb32667-07e7-467b-833e-589950670c0c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.create	2026-09-29 12:17:36.111072+02
fd754e06-7761-4049-8c34-6d4a686f5966	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.edit	2026-09-29 12:17:36.111072+02
12188ef0-c015-434b-a387-0bf81c288e74	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.delete	2026-09-29 12:17:36.111072+02
d3d69394-7cb0-4deb-bb93-9c8e11be7f8a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.approve	2026-09-29 12:17:36.111072+02
7509dfc9-22ab-4988-83c3-82616b88695e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	gunnybag.print	2026-09-29 12:17:36.111072+02
44da16ed-466c-4fe2-9afc-b83b98effe55	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.read	2026-09-29 12:17:36.111072+02
081cdfa0-8579-4831-9be9-cc32e1c0d9f3	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.create	2026-09-29 12:17:36.111072+02
6f77d3c8-be10-4286-9678-b015b7711030	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.edit	2026-09-29 12:17:36.111072+02
62e40678-eb0b-4626-9b27-4d5dd7d97b06	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.delete	2026-09-29 12:17:36.111072+02
e4990d0a-bb2a-48e8-957f-d28cbc55a25f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.approve	2026-09-29 12:17:36.111072+02
c273109a-0314-4f5b-9f81-fb1ff91fec28	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier.print	2026-09-29 12:17:36.111072+02
f1fd5f34-6a71-4237-93e9-0cc1106de447	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.read	2026-09-29 12:17:36.111072+02
cfcc9570-007d-424c-adf9-b27dc97177cd	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.create	2026-09-29 12:17:36.111072+02
55ac09cd-8b79-406e-ab0e-b93ea4602797	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.edit	2026-09-29 12:17:36.111072+02
c73d00bf-97ce-4727-b6c0-a4d8c696cafa	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.delete	2026-09-29 12:17:36.111072+02
23e4f1af-3208-4e35-a1b5-36b2014f152a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.approve	2026-09-29 12:17:36.111072+02
4be50a1c-8408-42fa-b05a-8d06f6de17b6	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer.print	2026-09-29 12:17:36.111072+02
98c4ba6b-d4da-4fb0-9c21-617c49fda38d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.read	2026-09-29 12:17:36.111072+02
a04dc838-3f8d-41fc-99c2-08c52b5c4715	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.create	2026-09-29 12:17:36.111072+02
bf0413ad-4a50-4726-b4de-3d129a91cb62	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.edit	2026-09-29 12:17:36.111072+02
41b29bad-1777-45e6-a92f-979c87887fc6	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.delete	2026-09-29 12:17:36.111072+02
04aabe4d-5f02-42a0-99f5-cbb597087404	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.approve	2026-09-29 12:17:36.111072+02
f7521a5f-896b-4b3c-9346-ecf5f312d80d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour.print	2026-09-29 12:17:36.111072+02
84d68b0d-2e5c-4a8c-b646-1799b4854894	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.read	2026-09-29 12:17:36.111072+02
d1313c67-afc6-41d6-b3e5-08325b32b5b8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.create	2026-09-29 12:17:36.111072+02
9630f609-4fc3-456e-a349-21ecbd6cc900	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.edit	2026-09-29 12:17:36.111072+02
1096a978-042f-4832-89cd-9466804a5f82	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.delete	2026-09-29 12:17:36.111072+02
0de2a02a-0c23-4d49-82d7-264436d4fae1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.approve	2026-09-29 12:17:36.111072+02
c693a5a6-f259-46af-861d-54c3a1145947	884e0a64-92b0-4444-85a5-c3e01b5b2b42	bagpurchase.print	2026-09-29 12:17:36.111072+02
ff1f8135-1086-4348-b7ed-58b72b1d4830	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.read	2026-09-29 12:17:36.111072+02
7b8ff4c9-0925-4181-aeab-480dd8f6c1de	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.create	2026-09-29 12:17:36.111072+02
11a9010e-16e4-441b-b7dc-3357ee0a7371	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.edit	2026-09-29 12:17:36.111072+02
fa12bacf-7bb9-4904-b176-89bfcda27348	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.delete	2026-09-29 12:17:36.111072+02
3feac507-f4a4-4330-a74a-28ccc8302e97	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.approve	2026-09-29 12:17:36.111072+02
9142a474-ad25-4588-b5d3-e57929bc56e8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	roles.print	2026-09-29 12:17:36.111072+02
bbf9242e-4f1f-450f-be58-092c9d447d9f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.read	2026-09-29 12:17:36.111072+02
4355bd3f-9df1-4665-81f5-9914888fa11e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.create	2026-09-29 12:17:36.111072+02
c1badc34-7731-4736-a30c-6957471014c1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.edit	2026-09-29 12:17:36.111072+02
93c17e2b-824c-414f-86a6-6bb2057c6333	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.delete	2026-09-29 12:17:36.111072+02
0f11a0f5-0acb-479e-8445-9ad7387e806a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.approve	2026-09-29 12:17:36.111072+02
cec95c7c-a0c1-46c4-8f2a-0a012d86a0fe	884e0a64-92b0-4444-85a5-c3e01b5b2b42	users.print	2026-09-29 12:17:36.111072+02
d9b97b58-58ed-4e7b-9127-4a19be58f59f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.read	2026-09-29 12:17:36.111072+02
6715bc87-cb2f-43ab-bef2-1b3942706450	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.create	2026-09-29 12:17:36.111072+02
90a6462f-025a-422e-aa6e-e034c2a9a041	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.edit	2026-09-29 12:17:36.111072+02
511c12e7-9ac1-44ca-9b21-fefe87ee4159	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.delete	2026-09-29 12:17:36.111072+02
056111c7-6744-4a03-810c-0486b5ea73f9	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.approve	2026-09-29 12:17:36.111072+02
3c467d39-70c3-4820-9a54-e6e7bccbcba1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	user-permission.print	2026-09-29 12:17:36.111072+02
9d7a4e7a-b495-40f8-a990-58350410150b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.read	2026-09-29 12:17:36.111072+02
205c5745-3f68-4594-b7de-b245bda59264	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.create	2026-09-29 12:17:36.111072+02
f04aae6d-2187-451e-9477-286300ba5ee2	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.edit	2026-09-29 12:17:36.111072+02
9d53c99d-4468-430a-9c95-c2772a8e0a82	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.delete	2026-09-29 12:17:36.111072+02
0db82d6a-109a-4708-8663-455482d9d04c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.approve	2026-09-29 12:17:36.111072+02
2ed8ef27-cf7c-4a81-a07e-f5e3bc180737	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branches.print	2026-09-29 12:17:36.111072+02
bd9f2c54-4eed-4a70-895a-55a5c2daf88e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.read	2026-09-29 12:17:36.111072+02
868f022e-63aa-4471-9164-8f180e4c6f27	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.create	2026-09-29 12:17:36.111072+02
de92e35d-12b9-4921-99aa-1450d7c788b8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.edit	2026-09-29 12:17:36.111072+02
09de88ee-6d7f-49b2-ab17-dd298843baf1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.delete	2026-09-29 12:17:36.111072+02
8e6bb589-d555-4b0c-a72e-146554de3219	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.approve	2026-09-29 12:17:36.111072+02
fd81f443-5e61-4454-ad3a-1890ec829b91	884e0a64-92b0-4444-85a5-c3e01b5b2b42	branch-master.print	2026-09-29 12:17:36.111072+02
4931d068-0513-430b-907b-04e7be34b820	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.read	2026-09-29 12:17:36.111072+02
6b2795aa-8dea-4599-8039-ea3acd27b4bd	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.create	2026-09-29 12:17:36.111072+02
222b7351-385d-462f-9f86-56f5fb536640	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.edit	2026-09-29 12:17:36.111072+02
06172744-6746-424f-9884-159d8983fac7	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.delete	2026-09-29 12:17:36.111072+02
45c728bd-c3a6-4eaf-acbe-55e402688d61	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.approve	2026-09-29 12:17:36.111072+02
d5ea83c4-c09e-4a3f-9088-a97e608b8ec1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-order.print	2026-09-29 12:17:36.111072+02
a048bb50-d721-43ba-af1f-bbfa347caff8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.read	2026-09-29 12:17:36.111072+02
871a19cd-6cdd-469c-8375-8929948419a6	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.create	2026-09-29 12:17:36.111072+02
84a6fdb1-7dda-40dd-80d8-d1f5bb79d701	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.edit	2026-09-29 12:17:36.111072+02
8aba1a11-beef-4a90-8af2-1904f9519408	06b64a50-60d0-48c1-a502-981fcdba184b	customer-receipt.print	2026-09-29 12:32:21.525545+02
7ed5ae79-0fa0-489c-8593-beb3cea42284	06b64a50-60d0-48c1-a502-981fcdba184b	supplier-payment.print	2026-09-29 12:32:21.525545+02
46c109bd-1e60-46d3-a3ed-2796be83de2d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.edit	2026-09-29 15:06:10.650094+02
854d09f0-b243-4c75-92ba-fbd04ecf21c1	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.delete	2026-09-29 15:06:10.650094+02
e4b65fc5-4eb0-4d16-a160-c9c67e67312f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.approve	2026-09-29 15:06:10.650094+02
6c8ed843-44bb-418f-b3fc-6893f578528f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.print	2026-09-29 15:06:10.650094+02
809062c9-6bcb-402a-9a65-6e93c94efcdf	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.read	2026-09-29 15:06:10.650094+02
fe739464-db2c-488b-b11d-6159922ea4e1	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.create	2026-09-29 15:06:10.650094+02
d3fb2d4f-7623-4ded-b05d-8cc07d4b1474	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.edit	2026-09-29 15:06:10.650094+02
7e0304e4-53c8-4984-bdcd-301105cce3fe	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.delete	2026-09-29 15:06:10.650094+02
e5bdcdbe-1af4-4d4b-80f7-2626171e2fd7	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.approve	2026-09-29 15:06:10.650094+02
9dda8a0e-5560-4c19-94cb-a7031b212830	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	item.print	2026-09-29 15:06:10.650094+02
2345c85d-4837-4e83-823f-03ee1021256e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.read	2026-09-29 15:06:10.650094+02
7127bf3a-3208-4c89-9da8-43ebe5bf4144	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.create	2026-09-29 15:06:10.650094+02
9ea82772-fb07-4e76-bc61-e69a10e004af	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.edit	2026-09-29 15:06:10.650094+02
84c9de1b-9fed-458b-a3a1-b46cdfd1141d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.delete	2026-09-29 15:06:10.650094+02
2321a6c4-d665-42d6-bf5c-bfae7d36e97a	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.approve	2026-09-29 15:06:10.650094+02
0b5da521-13eb-4189-9d74-7802556eec69	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	gunnybag.print	2026-09-29 15:06:10.650094+02
aa2a8730-9ea4-4dd8-830e-9d76acd5b81a	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.read	2026-09-29 15:06:10.650094+02
f059ff64-483c-40ef-bc97-0c1031965490	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.create	2026-09-29 15:06:10.650094+02
174aa3c8-b917-4917-a70c-10b40bfa4035	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.edit	2026-09-29 15:06:10.650094+02
3e3b013a-5030-4541-a183-442a70feee5d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.delete	2026-09-29 15:06:10.650094+02
ad788e01-7579-47ed-8d57-50f73c537bfe	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.approve	2026-09-29 15:06:10.650094+02
ff4da090-ca84-46b9-a9a2-172f223d6a13	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier.print	2026-09-29 15:06:10.650094+02
2fcf65a4-1a44-46ba-b43b-7d18f106b4e3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.read	2026-09-29 15:06:10.650094+02
7ce46fa1-7873-4f33-ab7b-74cc02f2954c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.create	2026-09-29 15:06:10.650094+02
75174f20-fcc5-49d2-b671-0bd85d865ace	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.edit	2026-09-29 15:06:10.650094+02
d96daf1e-931b-4ce8-82df-69fd371b34d5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.delete	2026-09-29 15:06:10.650094+02
8a60d54d-0d65-4a83-a8c3-a823eed8de1c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.approve	2026-09-29 15:06:10.650094+02
3c824654-4f79-4c54-ade3-5054c85302e5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer.print	2026-09-29 15:06:10.650094+02
0dfd5f40-841a-4639-aaa7-70401d82afc0	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.read	2026-09-29 15:06:10.650094+02
75b1053d-c3e7-4b64-b888-392735aba30e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.create	2026-09-29 15:06:10.650094+02
5d8045aa-b1da-4505-ac5d-360aa202bdfe	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.edit	2026-09-29 15:06:10.650094+02
c2678b79-0c76-405a-a9a9-753c7132dfa2	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.delete	2026-09-29 15:06:10.650094+02
03b0b920-daff-437e-8bb1-7344e8ec1fc9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.approve	2026-09-29 15:06:10.650094+02
e1fa0ed4-da22-4873-9ab0-86ef322ea71e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour.print	2026-09-29 15:06:10.650094+02
1b3d9eb8-1602-448b-843c-db179f8b89e3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.read	2026-09-29 15:06:10.650094+02
687e1719-996f-496f-b90a-9b68b8dd015a	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.read	2026-09-29 12:15:10.959745+02
36b1df90-3ab8-443e-80c4-f2517cd88481	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.create	2026-09-29 12:15:10.959745+02
0e8cda2e-9eb7-4d39-bec4-f704bb1f3598	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.edit	2026-09-29 12:15:10.959745+02
808d5011-bd4c-4f3e-b6e4-b8c21b388465	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.delete	2026-09-29 12:15:10.959745+02
b7fcf88a-078f-4f38-be74-c79bb0d9d3e2	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.approve	2026-09-29 12:15:10.959745+02
5a719cc2-609a-472d-90f0-a820461888d6	a93abf11-3b7b-4a73-9a4d-487c9240341c	dashboard.print	2026-09-29 12:15:10.959745+02
a9f45f20-5284-4f38-8592-1138130a53b2	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.read	2026-09-29 12:15:10.959745+02
b1159241-3138-46f0-bbfb-f06cbc01d34c	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.create	2026-09-29 12:15:10.959745+02
e8d6e621-209d-442c-8452-c961ad2860b4	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.edit	2026-09-29 12:15:10.959745+02
a7605b2d-953b-4918-bcc5-dfba9d185b3e	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.delete	2026-09-29 12:15:10.959745+02
f4aa3909-631e-43e6-9732-220c9b8dc980	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.approve	2026-09-29 12:15:10.959745+02
a2bb61ac-a018-4bf2-9be8-e136ee5ea0dd	a93abf11-3b7b-4a73-9a4d-487c9240341c	organization.print	2026-09-29 12:15:10.959745+02
47677db1-5cf6-45fa-8a0f-27ea1917bfcd	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.read	2026-09-29 12:15:10.959745+02
d534218d-1161-49b8-b48e-f34614e52b0d	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.create	2026-09-29 12:15:10.959745+02
d167b03c-e9cc-42bc-a2be-199c2f18e24a	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.edit	2026-09-29 12:15:10.959745+02
7c699cc6-7fca-45be-b8fd-b7d07711f1d6	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.delete	2026-09-29 12:15:10.959745+02
6f4d5bf0-e1ce-40e7-ae4c-373f4ed97515	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.approve	2026-09-29 12:15:10.959745+02
7bbe5707-75f2-46f0-8d18-0145296f11fb	a93abf11-3b7b-4a73-9a4d-487c9240341c	item.print	2026-09-29 12:15:10.959745+02
0fe9e892-5578-4276-b67d-1238baaed98a	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.read	2026-09-29 12:15:10.959745+02
604503ba-9066-46ed-8700-0519029640a6	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.create	2026-09-29 12:15:10.959745+02
97c240a1-f677-4250-a155-609a1aa3361c	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.edit	2026-09-29 12:15:10.959745+02
b055600a-c4b1-41a4-9722-8afbd9b36e48	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.delete	2026-09-29 12:15:10.959745+02
21a60225-edd0-4cef-94c3-86e2c11b4c06	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.approve	2026-09-29 12:15:10.959745+02
ed76a667-e2a5-4b7b-8d23-9309faa033c0	a93abf11-3b7b-4a73-9a4d-487c9240341c	gunnybag.print	2026-09-29 12:15:10.959745+02
96dd8efa-872f-440b-9862-ed5a127ad3db	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.read	2026-09-29 12:15:10.959745+02
adda2ab8-3d28-4925-a7bc-f75d758fbfbc	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.create	2026-09-29 12:15:10.959745+02
67da9857-02d5-4089-b03d-4f60ce6d8c0f	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.edit	2026-09-29 12:15:10.959745+02
8b522738-cb3f-42c2-a7e8-09335af037be	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.delete	2026-09-29 12:15:10.959745+02
b61eb753-15f7-40ec-98b3-675c7b1f3e4a	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.approve	2026-09-29 12:15:10.959745+02
a1e46059-79af-4450-bc78-9dfea3fccea7	a93abf11-3b7b-4a73-9a4d-487c9240341c	supplier.print	2026-09-29 12:15:10.959745+02
9a8bcecd-9ed1-4e38-a508-800f2ec1c157	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.read	2026-09-29 12:15:10.959745+02
4462ddc3-96b7-41c9-9f0c-9ec4a57e36c4	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.create	2026-09-29 12:15:10.959745+02
f0e001c8-fe34-4c28-8307-141d4a7195b8	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.edit	2026-09-29 12:15:10.959745+02
a67f0311-4239-4884-b51c-f234d52f8d45	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.delete	2026-09-29 12:15:10.959745+02
48df7bfc-59fe-4507-9977-bf7199f30115	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.approve	2026-09-29 12:15:10.959745+02
d5761c07-a414-4ff9-961f-ed946d620e3b	a93abf11-3b7b-4a73-9a4d-487c9240341c	customer.print	2026-09-29 12:15:10.959745+02
bd129c97-ddce-4ff6-983f-f0edf6f55744	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.read	2026-09-29 12:15:10.959745+02
13f3bc68-8bf2-4ed5-9a98-7a32b9ba33ac	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.create	2026-09-29 12:15:10.959745+02
9a6ab359-0508-4cae-b2cf-97291f0e3809	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.edit	2026-09-29 12:15:10.959745+02
b31d4d5a-57a8-4a84-ac96-6a741a33d3ed	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.delete	2026-09-29 12:15:10.959745+02
428656ce-d97d-4279-ac01-5e1dfe25fea5	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.approve	2026-09-29 12:15:10.959745+02
38e66b27-1e48-4c51-8322-78c53553ca83	a93abf11-3b7b-4a73-9a4d-487c9240341c	labour.print	2026-09-29 12:15:10.959745+02
bd5e0815-ec65-4b85-94f5-8b7f8c93ed9d	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.read	2026-09-29 12:15:10.959745+02
cb085dc9-6670-478b-b40c-57a9cb42903a	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.create	2026-09-29 12:15:10.959745+02
22862301-f51c-4b98-b893-d2f717ee0a38	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.edit	2026-09-29 12:15:10.959745+02
61f5c063-7adb-4ea1-9cb3-92b22006f6ea	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.delete	2026-09-29 12:15:10.959745+02
78c09175-6c44-4707-9b46-ac7bbea519cc	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.approve	2026-09-29 12:15:10.959745+02
275123b0-b506-47d2-94d4-5b2db595bbdb	a93abf11-3b7b-4a73-9a4d-487c9240341c	bagpurchase.print	2026-09-29 12:15:10.959745+02
d05285dc-d575-40e5-a0d6-f5ed0083ee43	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.read	2026-09-29 12:15:10.959745+02
5b750761-70e0-4357-8a93-b16d5241e068	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.create	2026-09-29 12:15:10.959745+02
5f5bec8c-05c6-44b4-8929-acf743546a99	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.edit	2026-09-29 12:15:10.959745+02
19a53222-8f21-4365-8e85-86ac9ab4a930	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.delete	2026-09-29 12:15:10.959745+02
6fac77b5-6e16-4352-abad-c98a0b2aecc0	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.approve	2026-09-29 12:15:10.959745+02
599cd14e-e3e2-4d65-9f8a-29834253398e	a93abf11-3b7b-4a73-9a4d-487c9240341c	roles.print	2026-09-29 12:15:10.959745+02
c3d0f5e3-bb01-4682-948a-8c25131fd39e	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.read	2026-09-29 12:15:10.959745+02
138cdd85-4464-4239-ab8b-29f8292c0bc3	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.create	2026-09-29 12:15:10.959745+02
24c225b5-433d-4025-ae4a-c785ee2361f9	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.edit	2026-09-29 12:15:10.959745+02
5c50ea94-2e31-4e6c-9a91-94651dc08da1	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.delete	2026-09-29 12:15:10.959745+02
d59037c0-a987-4d3f-ad94-3e6fed57b79c	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.approve	2026-09-29 12:15:10.959745+02
9205f112-79db-4555-8659-59e77a9a709c	a93abf11-3b7b-4a73-9a4d-487c9240341c	users.print	2026-09-29 12:15:10.959745+02
66a0dcef-a4cd-44b4-9eee-e496e0fc8614	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.read	2026-09-29 12:15:10.959745+02
5cee66ea-8820-4330-aac6-bfbc08d01e00	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.create	2026-09-29 12:15:10.959745+02
0e2afd25-60ed-4c79-af16-144e597f5978	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.edit	2026-09-29 12:15:10.959745+02
33a5dcd0-bc24-4687-b89c-fb4994aeb0e4	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.delete	2026-09-29 12:15:10.959745+02
73e4b11c-79cd-46b8-a14e-b5915aa336b1	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.approve	2026-09-29 12:15:10.959745+02
3dfa0c61-204e-44fe-8306-b42bbc06d538	a93abf11-3b7b-4a73-9a4d-487c9240341c	user-permission.print	2026-09-29 12:15:10.959745+02
55c44de8-943a-413e-a4bc-83cb0aade687	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.read	2026-09-29 12:15:10.959745+02
67e50a83-273b-4773-8448-d472da40d52c	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.create	2026-09-29 12:15:10.959745+02
65bffd28-6990-4ab3-85fd-1c98e6625c88	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.edit	2026-09-29 12:15:10.959745+02
19ebaa32-0bb7-41d9-abc4-6c572f9cf77a	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.delete	2026-09-29 12:15:10.959745+02
71716d06-748a-4cdf-bc33-39b98bf42cdc	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.approve	2026-09-29 12:15:10.959745+02
23432766-5823-43b1-ae38-00b8d8faa06b	a93abf11-3b7b-4a73-9a4d-487c9240341c	branches.print	2026-09-29 12:15:10.959745+02
62851dee-f87d-47b3-b076-2fe8d0553316	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.read	2026-09-29 12:15:10.959745+02
db61a60d-d903-4aca-b8e4-7ae1993ac49e	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.create	2026-09-29 12:15:10.959745+02
d2f9d5af-6758-4c2c-a520-10218af82fb9	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.edit	2026-09-29 12:15:10.959745+02
c08b4faa-361a-472a-afea-ea0cf7ccd489	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.delete	2026-09-29 12:15:10.959745+02
9e261299-3ada-49a6-a26e-3d6bf611b3d4	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.approve	2026-09-29 12:15:10.959745+02
1de31322-fbb0-4296-99d6-30a71d910853	a93abf11-3b7b-4a73-9a4d-487c9240341c	branch-master.print	2026-09-29 12:15:10.959745+02
89e763ea-e1df-4fc7-860b-80d9c67136b5	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.read	2026-09-29 12:15:10.959745+02
ff9b660c-c1aa-4f99-b8cf-56900030adb9	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.create	2026-09-29 12:15:10.959745+02
6312a60c-bb82-4254-b6fb-c9ae85b4515d	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.edit	2026-09-29 12:15:10.959745+02
acb583ee-a488-4132-96bd-480d7086855a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.approve	2026-09-29 12:39:43.17235+02
8f5b5317-0f1f-4e53-9c2b-8c91cae9ad33	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.create	2026-09-29 12:39:43.17235+02
be8bd2df-b08b-4a42-b76f-115e17271183	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.delete	2026-09-29 12:39:43.17235+02
cc3b4970-816f-40de-8e4f-a1fbca8a6605	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.edit	2026-09-29 12:39:43.17235+02
6e3415ad-3191-4e0e-b25f-87e3be85e2fa	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.print	2026-09-29 12:39:43.17235+02
42325eef-b939-4b7f-91f8-91e0c186b4a8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	bagpurchase.read	2026-09-29 12:39:43.17235+02
adebe867-bc61-4638-91e5-a41d38184b1e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.approve	2026-09-29 12:39:43.17235+02
fc31cdeb-3ab3-4dd4-bee0-2f8735202bfa	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.create	2026-09-29 12:39:43.17235+02
7084877b-98f3-4dd5-9f0b-fe315a8ec5cd	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.delete	2026-09-29 12:39:43.17235+02
f2703d17-48f5-4d15-bb0a-eb3a4f8f9ee5	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.edit	2026-09-29 12:39:43.17235+02
1ff8b7f4-d554-4f16-bff2-839cd27dc2f9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.print	2026-09-29 12:39:43.17235+02
ef502454-3705-4118-a8d9-308dcdc3f48f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branch-master.read	2026-09-29 12:39:43.17235+02
9fa6410a-8bdc-4529-8667-9ec87cf6d760	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.create	2026-09-29 12:39:43.17235+02
6d69c1e0-363b-4193-bff4-6ffc02ed4966	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.read	2026-09-29 12:39:43.17235+02
a0c6f458-4a30-494e-9193-74fe1c57575a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.read	2026-09-29 12:39:43.17235+02
730c56bb-4ca3-430d-897c-ddfa256ed425	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.delete	2026-09-29 12:39:43.17235+02
e019e04f-a0f0-44c8-8a1a-2238494434f5	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.print	2026-09-29 12:39:43.17235+02
b605a2a4-9cdf-4ab7-bfb8-929493328edb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.read	2026-09-29 12:39:43.17235+02
82ebc9c0-92ab-4791-a4c0-377ef3050a16	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.read	2026-09-29 12:39:43.17235+02
bbba84bf-05a0-4af3-8ad6-83ad3e5624bb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.approve	2026-09-29 12:39:43.17235+02
0d4af673-581a-4105-b180-9af74c7e885e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.create	2026-09-29 12:39:43.17235+02
7133a430-c1a7-4d98-b029-5abd8b6e5017	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.delete	2026-09-29 12:39:43.17235+02
13b82bee-e235-4ab4-87a1-2381b86c4fe5	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.edit	2026-09-29 12:39:43.17235+02
3436afa8-59f8-4495-9d85-41207246f5d7	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.print	2026-09-29 12:39:43.17235+02
a43e0904-5351-47c0-a006-6a97af8ad410	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer.read	2026-09-29 12:39:43.17235+02
80cc6333-e2b8-4adc-bfdc-c50b4a29776c	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.approve	2026-09-29 12:39:43.17235+02
655977f9-5241-44e2-aafe-5d1e768a0aa8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.create	2026-09-29 12:39:43.17235+02
101e08ef-3322-4eb2-8df4-092c8b8e2b45	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.delete	2026-09-29 12:39:43.17235+02
08f31293-9472-4f50-9660-50829f8d0b7e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.edit	2026-09-29 12:39:43.17235+02
029aae56-cedd-4cca-a2a7-a940ba84d1aa	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.print	2026-09-29 12:39:43.17235+02
40be2841-ed2f-441c-8062-b30dc85a5675	0aceb539-6ff9-4822-b991-1319ecaa9b2b	dashboard.read	2026-09-29 12:39:43.17235+02
fe67f7cd-e78e-4ff3-b3b6-5305500bd665	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.approve	2026-09-29 12:39:43.17235+02
c33a2915-68da-4222-a261-7de74890d2a6	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.create	2026-09-29 12:39:43.17235+02
deef5bff-8351-4f4e-b4e7-8beec4cc1a54	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.delete	2026-09-29 12:39:43.17235+02
0342d2bd-293b-43ad-8909-abc53a221483	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.edit	2026-09-29 12:39:43.17235+02
95378af2-1259-4e84-b026-cb6f95f09636	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.print	2026-09-29 12:39:43.17235+02
6b914b4e-b523-4638-af89-76b10bc6ad76	0aceb539-6ff9-4822-b991-1319ecaa9b2b	gunnybag.read	2026-09-29 12:39:43.17235+02
9f0d75dc-96ff-44ec-9986-0648b92bd8c2	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.approve	2026-09-29 12:39:43.17235+02
ba3a917a-52af-4c3b-a285-3fdbd31b751f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.create	2026-09-29 12:39:43.17235+02
07b34fb4-330b-460d-9470-e0f0ca784567	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.delete	2026-09-29 12:39:43.17235+02
41855072-401f-4637-be74-8485c9335ae4	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.edit	2026-09-29 12:39:43.17235+02
46d33001-adb5-4cc7-8508-fa5b5511daff	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.print	2026-09-29 12:39:43.17235+02
c0be3b55-d350-42e6-bcb0-d1ff560c5db3	0aceb539-6ff9-4822-b991-1319ecaa9b2b	item.read	2026-09-29 12:39:43.17235+02
2efd1913-2557-4274-8d91-0a496d9e1ab9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.read	2026-09-29 12:39:43.17235+02
da3ec7bc-852b-407d-acc1-8ee55d02b999	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.delete	2026-09-29 12:39:43.17235+02
a028ddaa-a3b9-48fc-8334-ecf3963ac7d7	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.print	2026-09-29 12:39:43.17235+02
b81e23b5-71cb-4761-a8c4-143d6663913a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.read	2026-09-29 12:39:43.17235+02
c0c76bbc-9831-4e8c-8995-cdbe18399b10	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.approve	2026-09-29 12:39:43.17235+02
7ce2aaaf-d25f-4224-a363-b2f87000c35f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.create	2026-09-29 12:39:43.17235+02
d52cac68-7eb4-446b-882f-9d1898fe21c8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.delete	2026-09-29 12:39:43.17235+02
de30af27-1760-4da2-8260-d12c5dc8254e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.edit	2026-09-29 12:39:43.17235+02
95de9bc7-93a3-4917-a06e-9dd41b702d39	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.print	2026-09-29 12:39:43.17235+02
bd63335c-2e5f-47f0-9233-1f2667b77995	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour.read	2026-09-29 12:39:43.17235+02
31b4eec3-5265-4ff1-b6a7-307debd69de6	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.delete	2026-09-29 12:15:10.959745+02
ab93d317-f26a-4bcc-b3bf-b3d8d447fe1d	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.approve	2026-09-29 12:15:10.959745+02
9625f8b5-aaf2-4a5b-b8fa-7a7cccae8f51	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-order.print	2026-09-29 12:15:10.959745+02
ebed0a38-da8a-4891-80d1-5c5926100bdb	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.read	2026-09-29 12:15:10.959745+02
5e4cb688-2901-4f98-aa97-78692897113c	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.create	2026-09-29 12:15:10.959745+02
865f588e-9040-4212-a0de-d751a9437cba	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.edit	2026-09-29 12:15:10.959745+02
2875c852-bfd5-4667-9d0e-ff696141bf08	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.delete	2026-09-29 12:15:10.959745+02
754ae97d-5e34-46df-9f10-92748a366ed5	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.approve	2026-09-29 12:15:10.959745+02
194ed72a-abb3-4f1e-82e8-f3b2e59ade30	a93abf11-3b7b-4a73-9a4d-487c9240341c	purchase-invoice.print	2026-09-29 12:15:10.959745+02
1eb86208-bff1-4bc3-b2a6-31e947b31460	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.read	2026-09-29 12:15:10.959745+02
39d90507-117c-41cc-95b8-8a2b1dc3e4cc	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.create	2026-09-29 12:15:10.959745+02
1b800b21-334b-4c82-8cd2-918efdc8ca85	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.edit	2026-09-29 12:15:10.959745+02
d2e52377-8a08-4d1b-b3bc-38c295031038	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.delete	2026-09-29 12:15:10.959745+02
35c74b67-7912-4cc1-8ccb-f6b9e9e8966e	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.approve	2026-09-29 12:15:10.959745+02
fc21fa07-cb8d-492f-bdf4-a8bc3423546f	a93abf11-3b7b-4a73-9a4d-487c9240341c	sales.print	2026-09-29 12:15:10.959745+02
268475c5-c377-4347-bb32-7920c2735796	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.read	2026-09-29 12:15:10.959745+02
1f70d9db-86e8-4fa8-84cb-8004a1410699	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.create	2026-09-29 12:15:10.959745+02
d1522163-a2f1-478d-9ac9-7e58e0bbd1b9	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.edit	2026-09-29 12:15:10.959745+02
064567d3-f212-4f84-b612-f7624f1543d8	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.delete	2026-09-29 12:15:10.959745+02
def6a19d-8afb-47a0-af88-394ac12df8af	a93abf11-3b7b-4a73-9a4d-487c9240341c	loading-dispatch.approve	2026-09-29 12:15:10.959745+02
6de7ae46-b85d-432d-a509-1b4fc902ca34	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.delete	2026-09-29 12:17:36.111072+02
3b6fbcb3-192a-4c47-a0af-f4537b886269	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.approve	2026-09-29 12:17:36.111072+02
b5d5adbb-1cdb-45d0-ae98-3e4c7a7fd149	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-invoice.print	2026-09-29 12:17:36.111072+02
b3dd22f9-4c4d-4f6e-9da0-f91918d687be	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.read	2026-09-29 12:17:36.111072+02
1acfef88-01c5-4c4a-a935-b4318fd7e930	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.create	2026-09-29 12:17:36.111072+02
3e39d8df-13b9-4614-ae9e-0f669668fe98	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.edit	2026-09-29 12:17:36.111072+02
213e0453-2b52-4d12-a64b-84ee8aaae4be	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.delete	2026-09-29 12:17:36.111072+02
b4e8937e-f771-4780-85f8-49e8efd78734	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.approve	2026-09-29 12:17:36.111072+02
ee4968bd-21bc-4660-a896-f1ced6cadc53	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales.print	2026-09-29 12:17:36.111072+02
15ce646e-5b36-4b8f-a568-3ca420405969	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.read	2026-09-29 12:17:36.111072+02
31454927-0ebb-4cdc-b684-5f2553656c3d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.create	2026-09-29 12:17:36.111072+02
021436ad-8140-4fdf-a395-cb7c8d7fde97	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.edit	2026-09-29 12:17:36.111072+02
113bc3f8-e379-40ac-b957-3e7870dbfedd	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.delete	2026-09-29 12:17:36.111072+02
9a819661-20fe-40c0-867e-b04e9a48859e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.approve	2026-09-29 12:17:36.111072+02
484d51b4-6854-4d90-b7de-92ac8b8c4daf	884e0a64-92b0-4444-85a5-c3e01b5b2b42	loading-dispatch.print	2026-09-29 12:17:36.111072+02
bbc40fb4-9088-490b-b3e9-27ad5dc2b1b2	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.read	2026-09-29 12:17:36.111072+02
3581c97d-10a5-4833-84e8-baf4853c7817	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.create	2026-09-29 12:17:36.111072+02
a70b0b05-aee6-42d9-8c53-56316e0da5ec	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.edit	2026-09-29 12:17:36.111072+02
9c270b41-c9a0-48cc-8a93-56d64bb2e02e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.delete	2026-09-29 12:17:36.111072+02
6b8765f9-e838-4714-8a01-6968777b73fd	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.approve	2026-09-29 12:17:36.111072+02
f5464668-46ae-4599-ad28-5e2f71e9f56d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-receipt.print	2026-09-29 12:17:36.111072+02
c321385e-ca54-441b-9ad0-be417b2bddce	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.read	2026-09-29 12:17:36.111072+02
7a42a96a-4d61-4cea-9bdc-51f4f38f7df7	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.create	2026-09-29 12:17:36.111072+02
76c84988-de93-4bd0-8cad-f7fb03c62265	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.edit	2026-09-29 12:17:36.111072+02
f5fb2b5b-fe9a-40f4-8f01-61423cb7a977	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.delete	2026-09-29 12:17:36.111072+02
95a9b238-48a3-43e7-bb6c-101ebf9fd39d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.approve	2026-09-29 12:17:36.111072+02
b47436d6-c317-4886-b74a-ce7282958239	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-payment.print	2026-09-29 12:17:36.111072+02
27336f2b-6910-4f35-9786-e455cf8fc143	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.read	2026-09-29 12:17:36.111072+02
631d2ed6-06c3-4f0c-bf36-b6ffff7adbeb	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.create	2026-09-29 12:17:36.111072+02
490dec4c-a0c7-423a-9a39-036ffaa9ae26	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.edit	2026-09-29 12:17:36.111072+02
9be90026-ecc0-4e31-8ffd-b89bcada2d36	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.delete	2026-09-29 12:17:36.111072+02
95722da4-88a8-47a3-977b-4b4738d661dc	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.approve	2026-09-29 12:17:36.111072+02
5fc3e7f9-5f7b-4337-b098-767b419f84d4	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance.print	2026-09-29 12:17:36.111072+02
1cc8ac0f-6cbf-4274-9964-57b07a39f029	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.read	2026-09-29 12:17:36.111072+02
28749e57-9137-4d67-990e-c6ff678d365b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.create	2026-09-29 12:17:36.111072+02
22a819a4-36e9-410b-aefd-72cdd6b8c16c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.edit	2026-09-29 12:17:36.111072+02
49aea008-6fd7-4844-aa8c-f90d1ced52e1	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.delete	2026-09-29 12:17:36.111072+02
98e1ab94-7dcf-46c2-b05f-e46dcf9201fd	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.approve	2026-09-29 12:17:36.111072+02
df340f6d-95fa-4e5d-a596-29bebd79d61b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	cash-bank-expense.print	2026-09-29 12:17:36.111072+02
a1f9be31-e268-4e33-9b32-279cc521376a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.read	2026-09-29 12:17:36.111072+02
0e1eb644-f271-467b-a260-e0bd8bcd2ef8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.create	2026-09-29 12:17:36.111072+02
73685114-e046-4d59-a40e-5c6c06b4ad2b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.edit	2026-09-29 12:17:36.111072+02
45068938-28e9-409a-83ee-11a581cf04ca	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.delete	2026-09-29 12:17:36.111072+02
0299b772-0812-47ea-b9d1-e47e3535b26e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.approve	2026-09-29 12:17:36.111072+02
105edd29-eea1-4e54-951a-df35ec41002c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	purchase-register.print	2026-09-29 12:17:36.111072+02
8edf4110-5a50-4cda-ae44-ce733cf062e8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.read	2026-09-29 12:17:36.111072+02
0dccddb8-bf52-4df8-8546-00115598a4dc	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.create	2026-09-29 12:17:36.111072+02
669b418e-34c4-4e47-b97a-7f665426dbba	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.edit	2026-09-29 12:17:36.111072+02
4ed47789-778f-41a7-8cb9-309483ff7249	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.delete	2026-09-29 12:17:36.111072+02
3488142e-6e9c-425d-8d69-a0a208e5de75	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.approve	2026-09-29 12:17:36.111072+02
2be0cb1a-9e77-42e6-8bf8-07f4829407c7	884e0a64-92b0-4444-85a5-c3e01b5b2b42	sales-register.print	2026-09-29 12:17:36.111072+02
e1446f63-c24a-4d29-a6af-0c023fa900e8	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.read	2026-09-29 12:17:36.111072+02
e019a1f0-5b69-4d3b-93ec-db1517771d76	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.create	2026-09-29 12:17:36.111072+02
94bf3b9a-2e5b-451b-b800-ad5c66c56625	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.edit	2026-09-29 12:17:36.111072+02
abea0291-0254-4dc0-9781-7d9c0980740f	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.delete	2026-09-29 12:17:36.111072+02
9403c55c-adf7-4b22-a4e3-5557619750f5	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.approve	2026-09-29 12:17:36.111072+02
99b7e1b5-77fe-4d1f-bdfb-86650d428c91	884e0a64-92b0-4444-85a5-c3e01b5b2b42	supplier-statement.print	2026-09-29 12:17:36.111072+02
909296d4-4f20-4426-add8-13e19e07c52e	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.read	2026-09-29 12:17:36.111072+02
424369a0-6308-4215-9fff-b60d9abf8c19	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.create	2026-09-29 12:17:36.111072+02
e1577c8a-05fd-49a5-bc47-1a4f1e4c8877	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.edit	2026-09-29 12:17:36.111072+02
60d1f061-b48d-49a0-9fd9-f7228b0186e6	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.delete	2026-09-29 12:17:36.111072+02
356aa9ab-eecd-46fa-87d3-3d86dee9d645	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.approve	2026-09-29 12:17:36.111072+02
081d4abc-d436-4bf6-a35e-877e27cf9e46	884e0a64-92b0-4444-85a5-c3e01b5b2b42	customer-statement.print	2026-09-29 12:17:36.111072+02
99e90fe9-40f7-46ce-9051-2e17565f179b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.read	2026-09-29 12:17:36.111072+02
178394c9-2cb3-4da4-b9ee-7b3ff271106b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.create	2026-09-29 12:17:36.111072+02
ccc3b058-05a7-427d-8416-e1605bf76b25	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.edit	2026-09-29 12:17:36.111072+02
29744140-eddf-4b78-b2dd-81b499a3765d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.delete	2026-09-29 12:17:36.111072+02
84e49e07-09fa-4e8a-9cfc-c51eaa61244d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.approve	2026-09-29 12:17:36.111072+02
abf5432f-9f53-464c-9e23-1cc28c0ce162	884e0a64-92b0-4444-85a5-c3e01b5b2b42	labour-attendance-report.print	2026-09-29 12:17:36.111072+02
9563465f-d0ca-4dc0-93cd-c4ad54bc5272	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.read	2026-09-29 12:17:36.111072+02
c394c1ce-ddef-4e6e-9cd2-9464fae385ff	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.create	2026-09-29 12:17:36.111072+02
1d76fe88-95ab-41d9-887a-7a49a5e0c186	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.edit	2026-09-29 12:17:36.111072+02
f45be70e-aa47-420d-922d-3349d28a763a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.delete	2026-09-29 12:17:36.111072+02
e84d25ef-567e-4e4a-a0cb-9d7d074388d9	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.approve	2026-09-29 12:17:36.111072+02
48a28a8f-dd42-4b0e-85ef-dba31ffcdd98	884e0a64-92b0-4444-85a5-c3e01b5b2b42	pending-dispatch.print	2026-09-29 12:17:36.111072+02
b850fe82-82dd-4201-83a7-36d0ac2da54c	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.read	2026-09-29 12:17:36.111072+02
aafd6b42-c556-43d4-9d1c-73f7e2aea97b	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.create	2026-09-29 12:17:36.111072+02
185aff51-8ff9-4d4b-afe9-86706baf52c2	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.edit	2026-09-29 12:17:36.111072+02
571efb45-40fa-4f71-95e4-ff5fcec1c9b3	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.delete	2026-09-29 12:17:36.111072+02
84517a17-1545-4a86-b3fb-b535bf34e901	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.approve	2026-09-29 12:17:36.111072+02
ae01ad97-24fd-4aa4-90af-0ef2c2f9c44d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	profit-loss.print	2026-09-29 12:17:36.111072+02
af2298a2-5631-4afc-8e20-b24ed5168021	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.read	2026-09-29 12:17:36.111072+02
1535b344-a121-48db-b81a-97124f403c1a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.create	2026-09-29 12:17:36.111072+02
b244d163-a1da-4691-82c8-6ba969e51ea9	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.edit	2026-09-29 12:17:36.111072+02
6ce62437-b444-4e00-a3d4-f270e8a8374d	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.delete	2026-09-29 12:17:36.111072+02
7bb8b73a-11ae-418c-bde5-a427fc8570fe	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.approve	2026-09-29 12:17:36.111072+02
e55daeca-46c6-47a4-ab68-c4ddb854388a	884e0a64-92b0-4444-85a5-c3e01b5b2b42	outstanding.print	2026-09-29 12:17:36.111072+02
822ead8c-0367-41d1-98fc-b4339a6a53d3	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.delete	2026-09-29 12:39:43.17235+02
fe4fa454-515e-404f-926c-344808840c82	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.print	2026-09-29 12:39:43.17235+02
39a36d10-0963-4297-b162-039e8308d01e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.read	2026-09-29 12:39:43.17235+02
d5c65a5d-979b-4fd0-b766-f9862d8a7e13	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.approve	2026-09-29 12:39:43.17235+02
27d7d015-d887-4d66-8842-2fc36471187a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.create	2026-09-29 12:39:43.17235+02
8967814c-a5cf-487e-9cd3-0c1c06e93cfb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.delete	2026-09-29 12:39:43.17235+02
017d0f9f-6770-406b-a9d3-c37a66f531ac	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.edit	2026-09-29 12:39:43.17235+02
ea07fe25-f58a-44a4-aabf-34d956a9b97f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.print	2026-09-29 12:39:43.17235+02
6b7e570c-9f69-4252-8712-c86b5e17f41a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	organization.read	2026-09-29 12:39:43.17235+02
462be87c-92ca-40c4-9044-7a889b6bc8b5	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.delete	2026-09-29 12:39:43.17235+02
56faab79-6b27-459f-935c-6d0eb3636566	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.print	2026-09-29 12:39:43.17235+02
dfcfd1b5-4f0f-4f4f-8929-7ab640c10231	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.read	2026-09-29 12:39:43.17235+02
bda61cab-f57d-4604-9458-0250b36a6651	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.delete	2026-09-29 12:39:43.17235+02
c449de31-50c7-4783-b723-a5cd52557d41	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.print	2026-09-29 12:39:43.17235+02
243a0c9b-e0ea-4d26-9a98-64b581cd991d	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.read	2026-09-29 12:39:43.17235+02
b3d7b684-885f-4a81-b748-5c46c1c67e0d	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.delete	2026-09-29 12:39:43.17235+02
59bb045d-b55e-4929-b2b8-25a05e503465	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.print	2026-09-29 12:39:43.17235+02
888e009f-8b6c-4736-92d0-7cbd7762e392	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.read	2026-09-29 12:39:43.17235+02
6d529b41-ce5f-41cd-8b15-a25978e56199	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.read	2026-09-29 12:39:43.17235+02
4a8521c5-15d3-491a-ab1a-c4956807aa01	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.read	2026-09-29 12:39:43.17235+02
8c317574-040b-42f5-b3fb-e502ff606b86	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.read	2026-09-29 12:39:43.17235+02
91eca43a-f101-489e-9d29-e8a0f1e8cd79	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.read	2026-09-29 12:39:43.17235+02
8e8fcbd3-0d4d-4511-8272-a3af70aae1e0	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.read	2026-09-29 12:39:43.17235+02
5b26d68d-9ce8-458b-8e29-97b0ae5f5885	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.read	2026-09-29 12:39:43.17235+02
108cf8bb-293b-413a-918c-e199a04ef0b8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.delete	2026-09-29 12:39:43.17235+02
62910b9b-79fb-4e6c-b12b-0ba737a8df7a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.print	2026-09-29 12:39:43.17235+02
1aecd5b0-58ea-4e73-80cf-5eacefd509e4	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.read	2026-09-29 12:39:43.17235+02
c6c70a52-a36c-429b-a507-891466d18e71	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.read	2026-09-29 12:39:43.17235+02
abea53f4-9b0c-4a60-97d7-5b193d24c6d3	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.approve	2026-09-29 12:39:43.17235+02
ca9a3652-4f31-4c30-a243-56188f8d9369	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.create	2026-09-29 12:39:43.17235+02
145f5b86-6749-447f-988a-38cf4a4ead32	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.delete	2026-09-29 12:39:43.17235+02
53688424-3f56-4866-805e-6c4b76c5fed8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.edit	2026-09-29 12:39:43.17235+02
fb73b591-693b-4989-9424-5445f4b443b7	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.print	2026-09-29 12:39:43.17235+02
36b0b885-be00-42ad-aa12-271e8ea8a755	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier.read	2026-09-29 12:39:43.17235+02
2d8147bb-db32-4a5a-aae2-81cd29de3ca2	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.approve	2026-09-29 12:39:43.17235+02
5a0bb497-2854-436d-acde-96e45245f25b	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.create	2026-09-29 12:39:43.17235+02
322cd87a-21c1-4fd6-806b-83a947406241	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.delete	2026-09-29 12:39:43.17235+02
375c393e-da4c-4402-9bcc-bf9033630655	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.edit	2026-09-29 12:39:43.17235+02
ea41a7d5-c0f9-4454-a40d-cbc337fded34	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.print	2026-09-29 12:39:43.17235+02
dc3ef7da-c23a-4b3d-adb7-875b13869962	0aceb539-6ff9-4822-b991-1319ecaa9b2b	user-permission.read	2026-09-29 12:39:43.17235+02
69d4f8ef-e8ba-411b-9694-d5b4a0c4e54a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.read	2026-09-29 12:39:43.17235+02
21347d80-6b76-4817-87fa-0eef8ea247bc	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.create	2026-09-29 12:39:43.17235+02
031a9813-3d4c-49ed-950d-29a733af5c42	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.edit	2026-09-29 12:39:43.17235+02
97ee7ad5-c446-4bc7-b821-6803c02edb7e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.delete	2026-09-29 12:39:43.17235+02
f9feacd2-9ff3-44e9-bc66-2f1002e35e61	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.approve	2026-09-29 12:39:43.17235+02
683b2f5b-5b7d-4872-8873-e0a89eecd74a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	roles.print	2026-09-29 12:39:43.17235+02
f5576561-bd86-4f56-82a6-13800829154f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.create	2026-09-29 12:39:43.17235+02
b7a08c53-1f96-423e-b77d-2b444d30ca93	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.edit	2026-09-29 12:39:43.17235+02
c80382eb-96c3-4424-aacd-e71f6d37dcf6	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.delete	2026-09-29 12:39:43.17235+02
3f560e43-44cf-4691-a9e5-1cd2b3abfc0b	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.approve	2026-09-29 12:39:43.17235+02
95f0412d-a31f-4bd4-b2da-37851c7a1869	0aceb539-6ff9-4822-b991-1319ecaa9b2b	users.print	2026-09-29 12:39:43.17235+02
2503435a-8aa2-4a61-bb69-d1eedb3c11bd	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.edit	2026-09-29 12:39:43.17235+02
4f836f99-5767-4375-b04d-2ecdb3b6ca78	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.delete	2026-09-29 12:39:43.17235+02
e91dce44-cf24-4ac0-bf4e-db8e46f66ede	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.approve	2026-09-29 12:39:43.17235+02
21aed3d0-c722-4fd3-b863-15cedc2caaef	0aceb539-6ff9-4822-b991-1319ecaa9b2b	branches.print	2026-09-29 12:39:43.17235+02
4afe45a6-235a-43ec-a023-5d168e22650d	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.create	2026-09-29 12:39:43.17235+02
48fe4401-9618-4e0c-af6a-a313bcbab377	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.create	2026-09-29 12:39:43.17235+02
acaa2527-6682-4b86-89d9-ee244004b58a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.create	2026-09-29 12:39:43.17235+02
1d81493e-9e20-4a3e-a84c-2d7b67963366	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.create	2026-09-29 12:39:43.17235+02
3c979c37-c5df-4d07-96bd-b0924b54166f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.create	2026-09-29 12:39:43.17235+02
9955e3fc-4ed6-4f9e-ac7f-46aab2f6e8ba	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.create	2026-09-29 12:39:43.17235+02
cb5b660b-7c28-4264-a0e8-036e711f2edd	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.create	2026-09-29 12:39:43.17235+02
dc351832-7db1-4873-a5ab-ffa458f2c7bb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.create	2026-09-29 12:39:43.17235+02
210f65bd-8438-4dd2-ab2b-d01870276d9d	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.create	2026-09-29 12:39:43.17235+02
dd5f8127-a300-4ab8-ad51-3733001e8499	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.create	2026-09-29 12:39:43.17235+02
b4f362e6-6f51-44e3-9844-01b3e6795093	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.create	2026-09-29 12:39:43.17235+02
306c8fe0-4a7c-4539-bbe2-f6ef58cdc37b	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.create	2026-09-29 12:39:43.17235+02
66bc5c50-50a0-4fac-b43e-ba656217943c	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.create	2026-09-29 12:39:43.17235+02
60af6bf9-874b-46aa-821a-dcaa7ed035de	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.create	2026-09-29 12:39:43.17235+02
34f954ae-2f48-43ab-abbd-ccdfdffec689	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.create	2026-09-29 12:39:43.17235+02
b7438fc1-b0be-4676-be67-5fffe5c29cdb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.create	2026-09-29 12:39:43.17235+02
c4ae5e5c-353c-41e8-add8-d5dda9c2f32c	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.edit	2026-09-29 12:39:43.17235+02
32ca5ec2-433d-40e8-bbf4-8a95897bd837	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.edit	2026-09-29 12:39:43.17235+02
ff44f9b6-852c-43ac-9736-a0d4d5e0b34a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.edit	2026-09-29 12:39:43.17235+02
919ec91f-ece8-4386-8361-330035657296	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.edit	2026-09-29 12:39:43.17235+02
35e54195-5445-4e82-8268-36df9421a6fe	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.edit	2026-09-29 12:39:43.17235+02
226a061c-c9e0-419c-bc4c-ba2b85113774	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.edit	2026-09-29 12:39:43.17235+02
803c5489-d7f9-4154-a9ba-e86a80ca8d57	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.edit	2026-09-29 12:39:43.17235+02
5651d94a-98c6-4d73-b671-d69049a6dba1	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.edit	2026-09-29 12:39:43.17235+02
e461c577-a6ef-4453-8052-a7b8a2b7b374	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.edit	2026-09-29 12:39:43.17235+02
107e3c46-4a16-488a-993d-30ba5db8c27a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.edit	2026-09-29 12:39:43.17235+02
8c4301a9-a44c-4c53-afb4-53dfa6d86f6f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.edit	2026-09-29 12:39:43.17235+02
d966f6a1-0e1f-404c-93f6-f62f2ec4a0a5	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.edit	2026-09-29 12:39:43.17235+02
e51d03a9-59ef-4101-ae10-8f3d51d2e642	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.edit	2026-09-29 12:39:43.17235+02
e578bc81-133a-4e1f-836d-d3a72aae1797	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.edit	2026-09-29 12:39:43.17235+02
b1683fe6-bb24-417d-bc08-2e4f97b175e8	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.edit	2026-09-29 12:39:43.17235+02
62af33ab-3186-4148-89c3-30dccdba2b57	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.edit	2026-09-29 12:39:43.17235+02
75723ffe-98d8-4e9f-b404-40554cdbfa69	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.delete	2026-09-29 12:39:43.17235+02
43fcf4c0-38f2-465e-81b6-2182e5c796be	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.delete	2026-09-29 12:39:43.17235+02
f7dbb304-d9be-4f65-add1-86bd62214645	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.delete	2026-09-29 12:39:43.17235+02
2dfe1ae2-6519-41e6-bef4-be51453b2f24	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.delete	2026-09-29 12:39:43.17235+02
af3ac87e-ce32-4adf-9c05-66be301de95e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.delete	2026-09-29 12:39:43.17235+02
7ffd2d9e-8f7f-4caf-ba8e-a17593968afc	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.delete	2026-09-29 12:39:43.17235+02
e98a44f4-8478-4a7c-9783-9a403a75ab69	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.delete	2026-09-29 12:39:43.17235+02
bae6d226-10ac-4817-877c-404ee82204c9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.delete	2026-09-29 12:39:43.17235+02
65899b2d-08e4-44e9-9a85-12e1e6d98a99	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.delete	2026-09-29 12:39:43.17235+02
839c1ac9-91e0-4b36-a3e7-6ee55e46df75	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.approve	2026-09-29 12:39:43.17235+02
aafbd1fe-0283-419e-8963-395ca87301bb	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.approve	2026-09-29 12:39:43.17235+02
66cf4b38-487d-4a71-8e1b-8b186e06e0cf	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.approve	2026-09-29 12:39:43.17235+02
0a49c787-c236-4802-97e6-b223c3b13651	0aceb539-6ff9-4822-b991-1319ecaa9b2b	loading-dispatch.approve	2026-09-29 12:39:43.17235+02
04598181-d365-4b61-bda4-fe599d4902d0	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-receipt.approve	2026-09-29 12:39:43.17235+02
05a4a6aa-f5c0-48c5-a323-11930a19461a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-payment.approve	2026-09-29 12:39:43.17235+02
a4f8c233-bb53-443b-8c25-c0fac926768f	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance.approve	2026-09-29 12:39:43.17235+02
50713414-3c32-47bd-b22a-af3e64c062b9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.approve	2026-09-29 12:39:43.17235+02
5b1b9fd8-2c5c-44be-9ba2-3f20af9ed796	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.approve	2026-09-29 12:39:43.17235+02
27d69daa-aa0c-47ee-aaa8-5416043703c9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.approve	2026-09-29 12:39:43.17235+02
7ed4dd8a-3212-4156-ab5e-a222da3030ea	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.approve	2026-09-29 12:39:43.17235+02
966693ed-cd18-46e5-8aba-96cee1a4111a	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.approve	2026-09-29 12:39:43.17235+02
5efedcb8-45e4-4efd-9921-ac5d7e7277ce	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.approve	2026-09-29 12:39:43.17235+02
8b0f2640-2ca3-4e79-8262-51d4fe1e1c87	0aceb539-6ff9-4822-b991-1319ecaa9b2b	pending-dispatch.approve	2026-09-29 12:39:43.17235+02
aeacf36b-79de-4fd0-b774-8771c99b0f19	0aceb539-6ff9-4822-b991-1319ecaa9b2b	profit-loss.approve	2026-09-29 12:39:43.17235+02
31c9e0fe-a829-42ea-b776-eceea1e8a66d	0aceb539-6ff9-4822-b991-1319ecaa9b2b	outstanding.approve	2026-09-29 12:39:43.17235+02
8abdfd5f-e579-4385-91cd-3085093aa172	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-order.print	2026-09-29 12:39:43.17235+02
2235fd1e-fcc7-4270-82f2-a3b95077e8c9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-invoice.print	2026-09-29 12:39:43.17235+02
a48e00e4-64e5-40b1-be9e-87fa8e4077e3	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales.print	2026-09-29 12:39:43.17235+02
b074cbd7-6fff-48b7-b7e4-740c7c232da9	0aceb539-6ff9-4822-b991-1319ecaa9b2b	cash-bank-expense.print	2026-09-29 12:39:43.17235+02
0afdd0e7-8bbf-42ea-acff-9f9f6ca6658e	0aceb539-6ff9-4822-b991-1319ecaa9b2b	purchase-register.print	2026-09-29 12:39:43.17235+02
cf3d0ede-32bf-4abb-9e4c-2a3544f3db40	0aceb539-6ff9-4822-b991-1319ecaa9b2b	sales-register.print	2026-09-29 12:39:43.17235+02
5c097d1e-158a-4603-90a1-bf5cc6a91d49	0aceb539-6ff9-4822-b991-1319ecaa9b2b	supplier-statement.print	2026-09-29 12:39:43.17235+02
fe161ae5-3cad-4ced-b7cd-b2fb53511291	0aceb539-6ff9-4822-b991-1319ecaa9b2b	customer-statement.print	2026-09-29 12:39:43.17235+02
354d2840-51bb-4345-a276-bc2ec119df53	0aceb539-6ff9-4822-b991-1319ecaa9b2b	labour-attendance-report.print	2026-09-29 12:39:43.17235+02
784ff007-7085-4ac5-b14e-4479080b80e1	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.create	2026-09-29 15:06:10.650094+02
37e50c7a-567c-47a1-8b61-8646b311179e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.edit	2026-09-29 15:06:10.650094+02
68cbcbaf-0836-4d0f-9671-59e870c3892b	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.delete	2026-09-29 15:06:10.650094+02
af1aa687-62ec-4a19-a0fc-43d157e3c0a5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.approve	2026-09-29 15:06:10.650094+02
23261615-f8c6-4d8a-8902-fea391694e93	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	bagpurchase.print	2026-09-29 15:06:10.650094+02
6f709a3e-616f-4602-bda7-d9a6e7e385ab	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.read	2026-09-29 15:06:10.650094+02
6aab1b2f-feca-44e5-af24-224beefa95ad	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.create	2026-09-29 15:06:10.650094+02
53b09168-20bf-4687-9dcf-a10d9ce78a60	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.edit	2026-09-29 15:06:10.650094+02
577f75fc-a18d-43c6-baa7-2fd071b315f2	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.delete	2026-09-29 15:06:10.650094+02
0e1cb77c-3484-49db-bd22-f88cfd517d83	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.approve	2026-09-29 15:06:10.650094+02
ed80ccb9-fa70-4a83-8b15-ad7e36982ac9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	roles.print	2026-09-29 15:06:10.650094+02
c14ee129-fbd1-4a08-b18a-ea83d832e8be	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.read	2026-09-29 15:06:10.650094+02
792b898f-a32f-4678-b94d-d20cf59d9b51	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.create	2026-09-29 15:06:10.650094+02
a016fba4-2814-42c3-b510-ed8afbc55fa0	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.edit	2026-09-29 15:06:10.650094+02
7949de64-0e1a-408a-b6e4-8a6cefa639be	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.delete	2026-09-29 15:06:10.650094+02
3be0069d-7274-40f4-aa5e-2e010aa2a70b	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.approve	2026-09-29 15:06:10.650094+02
e9429b3e-ffe8-46a6-a774-7fa49e52a1ea	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	users.print	2026-09-29 15:06:10.650094+02
4784ef02-3c03-43d3-a4c1-fa13157e3809	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.read	2026-09-29 15:06:10.650094+02
bf40dd78-a6df-490a-a68b-ff93c90777ad	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.create	2026-09-29 15:06:10.650094+02
ada8750b-bae8-472c-922c-12c7101475f3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.edit	2026-09-29 15:06:10.650094+02
2b73562a-3dcb-4593-b74d-15d0c8e20837	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.delete	2026-09-29 15:06:10.650094+02
49292f49-71df-40e7-b5c8-cafb566b56b3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.approve	2026-09-29 15:06:10.650094+02
014d0c96-dc1e-4665-b814-7d3df135189e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	user-permission.print	2026-09-29 15:06:10.650094+02
ebefd983-67d8-4595-8434-98f70250e029	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.read	2026-09-29 15:06:10.650094+02
b6feb1a6-78b6-4fb2-b4c9-4106cadbe66e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.create	2026-09-29 15:06:10.650094+02
cf100f9d-da57-42b8-96f5-72aa953a23c6	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.edit	2026-09-29 15:06:10.650094+02
c0a6616a-4f88-40d9-87ae-a25ae0e59867	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.delete	2026-09-29 15:06:10.650094+02
ace11baa-9c84-4976-9c95-88f73e4f2c12	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.approve	2026-09-29 15:06:10.650094+02
40e66804-fd9b-4d45-8286-a781ccd43b44	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branches.print	2026-09-29 15:06:10.650094+02
ec851f1f-4a79-4208-aa12-d2aaa5498124	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.read	2026-09-29 15:06:10.650094+02
42267b8c-2613-4dff-8079-275cfdeb9e56	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.create	2026-09-29 15:06:10.650094+02
7b803128-911b-4a64-8e40-8c37b35675a1	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.edit	2026-09-29 15:06:10.650094+02
ea3df42a-8cf1-4818-94d2-a08a65b11ab5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.delete	2026-09-29 15:06:10.650094+02
5ca59a9b-dff1-4c4b-a25a-8c6f5732e4f0	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.approve	2026-09-29 15:06:10.650094+02
1456804b-f75f-48d8-b5a2-0f7df79d7b9a	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	branch-master.print	2026-09-29 15:06:10.650094+02
86ed1d1c-4ec6-418a-88b4-4ed5813162f5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.read	2026-09-29 15:06:10.650094+02
b07386e9-45da-4682-8352-a05741b4e080	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.create	2026-09-29 15:06:10.650094+02
f1024579-0073-4d3c-a132-a257c91da7be	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.edit	2026-09-29 15:06:10.650094+02
501d8707-addf-4bdb-bbc4-d903b22afa6d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.delete	2026-09-29 15:06:10.650094+02
a47076b9-2494-46cb-8dcf-0a1b64ecb85e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.approve	2026-09-29 15:06:10.650094+02
f87fe7ff-2259-474a-8bf2-c80149452ba9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-order.print	2026-09-29 15:06:10.650094+02
cd4508e7-8d25-4017-b346-a8683dc0dcfd	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.read	2026-09-29 15:06:10.650094+02
318ea488-76e8-4a1a-b838-523f4b0b50d3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.create	2026-09-29 15:06:10.650094+02
9545d3c1-0604-4510-a860-489fee0b3c88	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.edit	2026-09-29 15:06:10.650094+02
882925aa-a5e1-4c59-8f67-5e86bbfe847e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.delete	2026-09-29 15:06:10.650094+02
38558804-d380-4ee2-a19c-4546246f3c32	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.approve	2026-09-29 15:06:10.650094+02
4475eb35-3812-4a13-a74f-661c575e2af8	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-invoice.print	2026-09-29 15:06:10.650094+02
eaeb6229-1df5-46b0-a400-24a1f8fc264c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.read	2026-09-29 15:06:10.650094+02
f2bbfd24-e641-4b23-a90a-4316d840a8a2	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.create	2026-09-29 15:06:10.650094+02
ba75c1f0-ea51-4a67-8373-d475c7e42a28	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.edit	2026-09-29 15:06:10.650094+02
0616e254-4f7f-4adb-b6c0-1ccc18a4fc3b	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.delete	2026-09-29 15:06:10.650094+02
f3b69f52-b237-490e-924f-7ce8ad13ef15	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.read	2026-09-29 12:21:17.946335+02
02e8baa4-60c3-41d9-9b17-24a5354bef41	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.create	2026-09-29 12:21:17.946335+02
fe4986d1-9547-483e-aaef-8e4826c04fdf	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.edit	2026-09-29 12:21:17.946335+02
3c75d0df-faa9-4325-abd0-ba27f28cce3e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.approve	2026-09-29 15:06:10.650094+02
32b8e6da-557c-4ccb-a711-731b6ad1dcf8	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales.print	2026-09-29 15:06:10.650094+02
23237d12-9610-44f6-ade7-257c416d0074	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.read	2026-09-29 15:06:10.650094+02
b0b05425-4a12-4f89-b995-7e0dee14e83a	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.delete	2026-09-29 12:21:17.946335+02
3eeb8b60-7899-4032-8602-d7c402013eb0	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.approve	2026-09-29 12:21:17.946335+02
1d509376-925c-48a6-a537-c83c5144d47f	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	dashboard.print	2026-09-29 12:21:17.946335+02
9b8dff17-0ab6-4de0-9629-e22a18f0c8ed	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.read	2026-09-29 12:21:17.946335+02
1c6c4618-8364-4098-88f1-67eb0d73231d	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.create	2026-09-29 12:21:17.946335+02
1633227a-f709-4569-b702-ae9b69661965	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.edit	2026-09-29 12:21:17.946335+02
a430e458-efb4-47d0-891a-19e01abfcaec	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.delete	2026-09-29 12:21:17.946335+02
b67ba51b-3dc2-4b5b-80de-0b8c923f4527	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.approve	2026-09-29 12:21:17.946335+02
2b089513-b49c-408c-a50d-643a9cebe532	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	organization.print	2026-09-29 12:21:17.946335+02
a8f61247-f877-4e78-b975-17df8c8b6044	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.read	2026-09-29 12:21:17.946335+02
88b8b12e-f02c-434a-8095-a24d4ec741ab	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.create	2026-09-29 12:21:17.946335+02
9d82ec23-7d9f-41cc-b56d-4d6f1a72a5b4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.edit	2026-09-29 12:21:17.946335+02
abf6479b-bd1d-4d83-a414-680492367c72	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.delete	2026-09-29 12:21:17.946335+02
853b69d0-96fb-4dbe-bc5a-7ef93dcf0994	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.approve	2026-09-29 12:21:17.946335+02
1608ecf2-6395-4fd4-8278-85c2f7713d0f	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	item.print	2026-09-29 12:21:17.946335+02
1e804977-2fcb-439a-99bf-ed7141c01490	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.read	2026-09-29 12:21:17.946335+02
4eff48a1-cea5-4a5a-ad82-f4a16472a096	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.create	2026-09-29 12:21:17.946335+02
beb48582-e322-443d-b5da-1185e8a7527e	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.edit	2026-09-29 12:21:17.946335+02
7c9eab67-a6ea-4146-bf53-f31f6c4e609b	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.delete	2026-09-29 12:21:17.946335+02
0603c499-d781-4096-b789-d8f25a31cd0c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.approve	2026-09-29 12:21:17.946335+02
14133173-e312-4082-8987-d1f934cca4b1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	gunnybag.print	2026-09-29 12:21:17.946335+02
c89b237c-1be1-4708-8d08-7bcc1a232fb1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.read	2026-09-29 12:21:17.946335+02
ac0d17c0-ae9b-4d2f-90e4-1a392409923d	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.create	2026-09-29 12:21:17.946335+02
ade77f12-f4bc-4d49-bf15-237b3142bfc5	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.edit	2026-09-29 12:21:17.946335+02
015be2ba-c5b0-4fa0-b48e-004a33adcdc0	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.delete	2026-09-29 12:21:17.946335+02
812c6d94-3417-4255-848b-e5d01d7594ac	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.approve	2026-09-29 12:21:17.946335+02
32aaaf17-fc0d-4f64-9aa8-0a37451b600a	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier.print	2026-09-29 12:21:17.946335+02
a0ec8bda-4a2c-425c-a2df-7e52b924d699	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.read	2026-09-29 12:21:17.946335+02
6112c186-676c-4681-a8e9-1170f55420aa	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.create	2026-09-29 12:21:17.946335+02
f58ad33b-2556-4be5-96aa-404a1bcf1d97	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.edit	2026-09-29 12:21:17.946335+02
8fbb7711-ab88-468d-966e-6ecfeb97adb4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.delete	2026-09-29 12:21:17.946335+02
634866a1-30c9-4376-a77c-3cd153ded928	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.approve	2026-09-29 12:21:17.946335+02
22cc1079-775a-40e5-9843-b3f8bc2d18ba	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer.print	2026-09-29 12:21:17.946335+02
37dc07a1-3837-41e0-acb9-5a1fa30af214	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.read	2026-09-29 12:21:17.946335+02
f7e5fb67-1133-49b1-9abe-795826efd0dd	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.create	2026-09-29 12:21:17.946335+02
de6d8ac9-761b-4227-bc8c-0cc84034576f	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.edit	2026-09-29 12:21:17.946335+02
dd02a4c7-0e44-4361-ab0d-011750f11684	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.delete	2026-09-29 12:21:17.946335+02
f941de28-a52c-406b-b93a-bdd4a0886101	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.approve	2026-09-29 12:21:17.946335+02
cb5991ba-3a3d-43aa-96fe-e281324b8290	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour.print	2026-09-29 12:21:17.946335+02
dc8b2a91-9daf-4a9e-8cba-8080d9952851	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.read	2026-09-29 12:21:17.946335+02
4a428730-d509-4301-9c84-7a20192e0589	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.create	2026-09-29 12:21:17.946335+02
c86b44bb-ec16-4add-b540-c722a4246c52	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.edit	2026-09-29 12:21:17.946335+02
ad0d1c0c-c1b4-41d6-b960-63578859513c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.delete	2026-09-29 12:21:17.946335+02
ccc40af3-c402-4aab-a517-c95ef05ee669	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.approve	2026-09-29 12:21:17.946335+02
883be2bb-1b8a-4c60-a323-2e69e66b140b	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	bagpurchase.print	2026-09-29 12:21:17.946335+02
117c9a6b-e78a-41fb-80b4-486fcb8b9ef2	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.read	2026-09-29 12:21:17.946335+02
2b82da7d-ffb8-4414-bffd-2c22a1584889	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.create	2026-09-29 12:21:17.946335+02
ec344420-22b1-4e1b-9f92-3e0ccc28fb63	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.edit	2026-09-29 12:21:17.946335+02
f28d6b97-71ef-48e7-9eea-c3e7cf2bbd03	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.delete	2026-09-29 12:21:17.946335+02
6942d32d-55b4-4a53-9923-5be6c682756b	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.approve	2026-09-29 12:21:17.946335+02
624fa042-9a2c-41c9-beb4-c3f73691388c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	roles.print	2026-09-29 12:21:17.946335+02
a28e483e-d681-418e-b42a-322f414fd3da	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.read	2026-09-29 12:21:17.946335+02
5f91aaf5-7dad-4084-bf74-8c034f040c74	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.create	2026-09-29 12:21:17.946335+02
8fc05dd6-4601-4aa9-b964-c6d20472d4d5	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.edit	2026-09-29 12:21:17.946335+02
829275d9-a041-4022-9237-d804f5d1b9b9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.delete	2026-09-29 12:21:17.946335+02
1d62b700-089d-497d-9ec2-0c3bf1feabdc	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.approve	2026-09-29 12:21:17.946335+02
d583c6e2-9387-401b-a1bc-67a597993422	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	users.print	2026-09-29 12:21:17.946335+02
daa34138-4b0f-4577-8747-534f7ffe96e0	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.read	2026-09-29 12:21:17.946335+02
5d81fae6-19c7-4b81-8fd3-28b8e486f7a9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.create	2026-09-29 12:21:17.946335+02
8b2634fa-3fd0-4842-8818-7b9405b1854d	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.edit	2026-09-29 12:21:17.946335+02
b59e1dcf-6eec-468a-8b27-280fe0974bff	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.delete	2026-09-29 12:21:17.946335+02
f6853348-93de-46fa-a0c2-297f91002b69	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.approve	2026-09-29 12:21:17.946335+02
42016b8b-8400-47c5-8b5f-b8fc4663b7d9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	user-permission.print	2026-09-29 12:21:17.946335+02
945d7a81-4c5f-4b2c-9a03-4b452d7fa7ee	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.read	2026-09-29 12:21:17.946335+02
c019bf0f-9bcf-401c-b490-f32b11ab7923	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.create	2026-09-29 12:21:17.946335+02
df5ad0bd-bbdc-4062-8498-22c8313d9f74	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.edit	2026-09-29 12:21:17.946335+02
07db551e-b2a0-4827-aa76-0b810c8774b6	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.delete	2026-09-29 12:21:17.946335+02
3dd2a048-9fcf-487b-b527-65df8dab829c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.approve	2026-09-29 12:21:17.946335+02
e88f35f7-e879-4806-8268-a61c7a2c9bc0	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branches.print	2026-09-29 12:21:17.946335+02
806cde46-349f-46cd-82a6-1e1f929d2c36	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.read	2026-09-29 12:21:17.946335+02
e219eae0-79d5-4642-8d94-de98aa91c983	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.create	2026-09-29 12:21:17.946335+02
2a149e6a-fd9c-4949-99a0-9b309871f6d8	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.edit	2026-09-29 12:21:17.946335+02
41d9fae3-d125-41ba-8e62-a16b08336ef0	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.delete	2026-09-29 12:21:17.946335+02
0511841d-bd2e-45f0-bd2e-32b8104ddfca	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.approve	2026-09-29 12:21:17.946335+02
46641b63-a41e-482f-b319-47b4595b76da	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	branch-master.print	2026-09-29 12:21:17.946335+02
1787bae8-1079-4d1a-b286-1dd3a66ad7ac	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.read	2026-09-29 12:21:17.946335+02
384d0e99-c49b-43bf-84a9-5d657337861e	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.create	2026-09-29 12:21:17.946335+02
e80d3bbc-87d8-433e-bb84-6a386cc6f118	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.edit	2026-09-29 12:21:17.946335+02
f7380260-2d79-494b-a6a4-8494fcf06af6	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.delete	2026-09-29 12:21:17.946335+02
0423f323-b16d-4d35-b450-a465d1a1f248	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.approve	2026-09-29 12:21:17.946335+02
cb023e78-95ce-438f-870a-3291b6f3a8ad	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-order.print	2026-09-29 12:21:17.946335+02
4f2742ef-34af-439b-a082-e12d52ef97b8	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.read	2026-09-29 12:21:17.946335+02
5a367112-79a6-4b6d-af9a-ca36eefbbe2f	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.create	2026-09-29 12:21:17.946335+02
52a56825-0e4a-4d0d-a929-6e220ce3d0b1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.edit	2026-09-29 12:21:17.946335+02
31f515d1-6e95-4710-acba-65a289e1bdba	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.delete	2026-09-29 12:21:17.946335+02
dcb0e892-cd71-4344-bcd2-506a904f6bb4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.approve	2026-09-29 12:21:17.946335+02
bc368096-8762-4d05-8b18-5db3ea678010	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-invoice.print	2026-09-29 12:21:17.946335+02
f4aea3bf-9614-46a6-9661-dceccb2544a5	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.read	2026-09-29 12:21:17.946335+02
82a0d7f9-e9d9-4b24-9fa3-6fe8e04978c1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.create	2026-09-29 12:21:17.946335+02
82e1c505-5b6c-4fad-85aa-212680b0ab28	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.edit	2026-09-29 12:21:17.946335+02
ba132680-43bd-49ce-8ef9-01fb1980c177	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.delete	2026-09-29 12:21:17.946335+02
2e32d7f9-5fb3-4bfc-9e8d-9c2636d03fc4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.approve	2026-09-29 12:21:17.946335+02
147047a0-b318-42ba-ad58-efae2ebdb64c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales.print	2026-09-29 12:21:17.946335+02
e5f62276-50f2-40e9-ac41-58983754cf53	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.read	2026-09-29 12:21:17.946335+02
dec978db-0c89-4a72-8a25-cea051fa7526	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.create	2026-09-29 12:21:17.946335+02
c1e8187f-2b64-414e-95ba-64ff92f707f4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.edit	2026-09-29 12:21:17.946335+02
7bd01f8a-5ae2-4eec-8393-399ceffac0ee	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.delete	2026-09-29 12:21:17.946335+02
04728126-3a17-4326-b059-7b9cb35daa47	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.approve	2026-09-29 12:21:17.946335+02
6b0c9158-c3b2-4784-8681-59d303ec9000	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	loading-dispatch.print	2026-09-29 12:21:17.946335+02
8b2ee1cd-57c9-410b-93a8-290fb1e80764	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.read	2026-09-29 12:21:17.946335+02
e3de0b86-74ff-4987-86d1-e9f8fbc4fb09	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.create	2026-09-29 12:21:17.946335+02
d9e3b3a7-3bb0-44c5-a0f1-f5b0fcf2c0bc	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.edit	2026-09-29 12:21:17.946335+02
dc2eb857-839b-40b8-9909-29ad5dd8883e	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.delete	2026-09-29 12:21:17.946335+02
f1652378-a771-4ccb-b20d-74dfb8c64eff	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.approve	2026-09-29 12:21:17.946335+02
41c3d886-05c4-44ff-8027-405c91b3a7a2	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-receipt.print	2026-09-29 12:21:17.946335+02
2cd51526-2841-4083-a75a-f7a73ac1e806	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.read	2026-09-29 12:21:17.946335+02
df9245cd-4e8b-454a-a453-9cbd46c05e3f	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.create	2026-09-29 12:21:17.946335+02
9f758d24-9260-4b4c-aa85-aeae16fa2673	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.edit	2026-09-29 12:21:17.946335+02
afc4a324-8ad6-47ca-b3e1-243085936eb1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.delete	2026-09-29 12:21:17.946335+02
15d7e1f6-30ef-4cad-8f4b-d9e08c7e1856	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.approve	2026-09-29 12:21:17.946335+02
ff59c3a6-902f-41b4-b931-4fc66178fef4	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-payment.print	2026-09-29 12:21:17.946335+02
7de50fc0-6f7e-4970-bc19-031a5c01e3f1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.read	2026-09-29 12:21:17.946335+02
b1442259-2c97-44eb-9e8d-8358fd7d6de6	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.create	2026-09-29 12:21:17.946335+02
62a309c7-ab4a-4707-ba5a-4c8ccbbf6f09	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.edit	2026-09-29 12:21:17.946335+02
352b044d-2658-4784-872a-49bfe6c71123	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.delete	2026-09-29 12:21:17.946335+02
a2857972-c7f1-40a5-ac14-d3b4dcf7e463	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.approve	2026-09-29 12:21:17.946335+02
783c4487-e403-40cd-b09b-8a35b9425971	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance.print	2026-09-29 12:21:17.946335+02
6c7e6ee6-77fa-4120-8db3-f3c04ba79fda	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.read	2026-09-29 12:21:17.946335+02
afbe3aed-ffad-4b23-b808-ba2f5f0515e8	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.create	2026-09-29 12:21:17.946335+02
fb62712c-bd69-47bd-8603-b9b19751ddca	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.edit	2026-09-29 12:21:17.946335+02
58d1b7fc-a2eb-4982-8085-56705468739c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.delete	2026-09-29 12:21:17.946335+02
ac8c73d3-f863-4179-9374-b62e2e1f94aa	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.approve	2026-09-29 12:21:17.946335+02
f0a6bdba-b944-418a-9b2b-08a5cd379c01	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	cash-bank-expense.print	2026-09-29 12:21:17.946335+02
55f2a332-f904-4ca0-9807-f9d488b70f28	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.read	2026-09-29 12:21:17.946335+02
3ff400eb-f77a-49ae-90e2-94ba7c37f100	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.create	2026-09-29 12:21:17.946335+02
5d6e7f76-b16c-4ca2-a78e-6c811cd0ae90	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.edit	2026-09-29 12:21:17.946335+02
a600dfc2-c7ed-4ee9-9abe-4723188c2424	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.delete	2026-09-29 12:21:17.946335+02
b9bb74d8-a9e0-408f-a7c9-aa7927fec7d1	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.approve	2026-09-29 12:21:17.946335+02
b579a5d3-98eb-4656-a71e-efe5a21a5919	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	purchase-register.print	2026-09-29 12:21:17.946335+02
b736f829-1966-4dae-90fe-aaa48c39f87b	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.read	2026-09-29 12:21:17.946335+02
a9ef400c-d2d4-48dc-bc5d-9fb1abd8fb92	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.create	2026-09-29 12:21:17.946335+02
031b05ca-f948-4b89-83c2-554da85bc601	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.edit	2026-09-29 12:21:17.946335+02
2ebace79-44e9-4706-b088-a4fb4776d083	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.delete	2026-09-29 12:21:17.946335+02
359c31c8-37f9-4761-a87a-d32ba04b4504	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.approve	2026-09-29 12:21:17.946335+02
2c4b2d9f-9145-424d-91a3-b5a3053f3410	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	sales-register.print	2026-09-29 12:21:17.946335+02
6a30d2dc-4eba-4d47-94f2-af3dfcd8c4cc	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.read	2026-09-29 12:21:17.946335+02
3acdc685-1c38-4ee9-ba8f-bf617c423da9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.create	2026-09-29 12:21:17.946335+02
f69858b0-17d7-4dd9-ba60-d6cf33ccd5ca	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.edit	2026-09-29 12:21:17.946335+02
20f91e36-e5b0-426e-8cf9-9994cd834c61	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.delete	2026-09-29 12:21:17.946335+02
3f15dfc9-8d62-4c51-9466-22270c0ae31e	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.approve	2026-09-29 12:21:17.946335+02
6102bd38-efcb-46d6-9af5-62fad8bfd95c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	supplier-statement.print	2026-09-29 12:21:17.946335+02
01a49e38-5b58-4ccd-a90d-14209feccda3	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.read	2026-09-29 12:21:17.946335+02
19fc4686-1815-4320-ac6a-ab586d0cd985	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.create	2026-09-29 12:21:17.946335+02
407e43e9-9bcf-4d8f-8645-4bb620490cae	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.edit	2026-09-29 12:21:17.946335+02
ead61971-57f4-4f27-a15b-ae33f7b7015a	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.delete	2026-09-29 12:21:17.946335+02
b9cd62cb-5247-43ed-99b3-d5456ace1493	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.approve	2026-09-29 12:21:17.946335+02
c47fb437-c06a-4127-84ce-e4884545f1ff	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	customer-statement.print	2026-09-29 12:21:17.946335+02
309a90fb-14bb-4e1a-8ca0-dcdfad38cc49	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.read	2026-09-29 12:21:17.946335+02
8e71dce7-3b81-44f1-8a01-075d8d52c342	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.create	2026-09-29 12:21:17.946335+02
c7ce6373-6d1b-42ba-b6d0-b9130b5f9c5b	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.edit	2026-09-29 12:21:17.946335+02
3c0e0eb7-beee-4df6-a317-d6603eeb448c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.delete	2026-09-29 12:21:17.946335+02
581243d1-a5ad-49aa-9562-ab4b2ab61a15	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.approve	2026-09-29 12:21:17.946335+02
0257636f-eaaf-4d0c-83e8-28b9492eafd3	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	labour-attendance-report.print	2026-09-29 12:21:17.946335+02
ed271f6a-581e-4c90-b5bd-608768ae2699	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.read	2026-09-29 12:21:17.946335+02
10e81a07-f73c-4d8a-9a28-126632b3fbe5	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.create	2026-09-29 12:21:17.946335+02
63125a60-ca45-4003-a5c7-4da0a8d5ca18	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.edit	2026-09-29 12:21:17.946335+02
ec6ec4e7-2fb5-4d73-a889-f2f81f50889e	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.delete	2026-09-29 12:21:17.946335+02
23fadf8e-c301-40eb-989b-ac0be59035ea	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.approve	2026-09-29 12:21:17.946335+02
1bd9d36b-4714-45db-aff8-e9589106b9c2	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	pending-dispatch.print	2026-09-29 12:21:17.946335+02
bd9ea694-6930-4ebf-8721-ee1ce777c801	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.read	2026-09-29 12:21:17.946335+02
d9fd0ac1-dc90-42ae-8202-459b6bb0d989	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.create	2026-09-29 12:21:17.946335+02
925a2c52-dbf9-4b96-9012-ef83333af2f9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.edit	2026-09-29 12:21:17.946335+02
52ffb18c-3b65-4495-88c3-f4c2827a75f3	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.delete	2026-09-29 12:21:17.946335+02
729557b2-29fc-4c4a-8a35-1db27c15c182	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.approve	2026-09-29 12:21:17.946335+02
b2da6008-7954-4a43-9323-23932a6bedc9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	profit-loss.print	2026-09-29 12:21:17.946335+02
b159ef3f-91b5-4520-9be3-eef99b7ce8b9	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.read	2026-09-29 12:21:17.946335+02
40dff224-bf27-4808-aff5-6a12202e88c6	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.create	2026-09-29 12:21:17.946335+02
288c1322-3501-43ab-8605-c7335876004d	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.edit	2026-09-29 12:21:17.946335+02
40205e0a-8c5e-47f2-8c83-2ed90c9c009c	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.delete	2026-09-29 12:21:17.946335+02
01255531-869b-47f7-931c-7f6504fad862	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.approve	2026-09-29 12:21:17.946335+02
8a4cd513-8037-4e12-9d58-ea2c2a4ba8cc	ab4c32f8-a1c3-4fa1-b851-5a1c27f41327	outstanding.print	2026-09-29 12:21:17.946335+02
f475e8e7-d735-45cd-9b13-dc9e0f5fcf35	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.read	2026-09-29 15:06:10.650094+02
0716e754-7c36-4404-b0c6-ead9d8e2c3f4	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.create	2026-09-29 15:06:10.650094+02
0cea48b0-538d-47f7-9f40-4780b2a46d41	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.edit	2026-09-29 15:06:10.650094+02
ef9a453d-c499-444d-aa98-c43b88e9164c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.delete	2026-09-29 15:06:10.650094+02
a7cc3643-5bf4-4ac9-afe6-559acdfb1e20	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.approve	2026-09-29 15:06:10.650094+02
be5dccfc-5b76-4760-af57-75a4b3267015	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	dashboard.print	2026-09-29 15:06:10.650094+02
023d231a-ff92-497a-8f1f-d7bb47105be8	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.read	2026-09-29 15:06:10.650094+02
63f54a36-e9fd-4ddb-ae04-be388aaaca69	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	organization.create	2026-09-29 15:06:10.650094+02
7d846594-e83b-41a0-bfa0-d59cfe26beca	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.create	2026-09-29 15:06:10.650094+02
8d47c2fe-4e69-447f-8001-0bbba40ba561	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.edit	2026-09-29 15:06:10.650094+02
e452f958-2c79-42e2-b072-914420e258bb	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.delete	2026-09-29 15:06:10.650094+02
e4b78123-f8a8-4c90-900f-63663e5fcc96	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.approve	2026-09-29 15:06:10.650094+02
510dbd07-04e5-4d30-9a2c-53d8a0741c9d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	loading-dispatch.print	2026-09-29 15:06:10.650094+02
36f8eb6a-726b-48dd-a3e3-f5d344d967bc	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.read	2026-09-29 15:06:10.650094+02
b592f792-0c3a-4871-8def-0660bf0a339e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.create	2026-09-29 15:06:10.650094+02
d364325d-1206-4481-93f2-643384163680	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.edit	2026-09-29 15:06:10.650094+02
62fb2ff3-1420-4120-9ea3-6a11397bdb50	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.delete	2026-09-29 15:06:10.650094+02
c575ab2c-6697-47f0-a1d4-4daff36a7686	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.approve	2026-09-29 15:06:10.650094+02
437f26ef-6b06-4f23-a792-eb88a2ffd72a	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-receipt.print	2026-09-29 15:06:10.650094+02
18680e19-4281-4b98-a144-d23f1fcf636d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.read	2026-09-29 15:06:10.650094+02
e24a6b3f-75f2-4b2d-98b5-71f363d56819	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.create	2026-09-29 15:06:10.650094+02
be0ddaa6-2a11-4441-ab0d-57a54877ed50	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.edit	2026-09-29 15:06:10.650094+02
280673fa-b192-4672-8f4e-413bf1467212	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.delete	2026-09-29 15:06:10.650094+02
8780fc21-6ab1-49cf-a0f6-5896c58cf9ea	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.approve	2026-09-29 15:06:10.650094+02
3d11ef1f-e72d-4dca-be0f-feaa855b2cb8	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-payment.print	2026-09-29 15:06:10.650094+02
90d4bdc2-eddd-4fab-ba21-62df314b527a	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.read	2026-09-29 15:06:10.650094+02
27828c54-a10a-49f0-8703-4f44b0650345	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.create	2026-09-29 15:06:10.650094+02
94e85e0c-668b-486b-aa09-5829283301a3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.edit	2026-09-29 15:06:10.650094+02
affd09e6-7ccc-4430-9232-4365efc08efc	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.delete	2026-09-29 15:06:10.650094+02
d03fb287-db04-46a3-a4da-0a561ae3ed95	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.approve	2026-09-29 15:06:10.650094+02
655104f3-dd4e-4dad-a57c-397c41c8158e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance.print	2026-09-29 15:06:10.650094+02
3ed7c46d-8f8e-44c1-8d9b-945ab03f9913	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.read	2026-09-29 15:06:10.650094+02
15b2daa1-8634-4d68-aaaf-3c7b10b062a6	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.create	2026-09-29 15:06:10.650094+02
790162a4-05d9-47b5-98ce-8c1b29402310	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.edit	2026-09-29 15:06:10.650094+02
afee644a-0277-450d-98a1-9f7bacabb1cf	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.delete	2026-09-29 15:06:10.650094+02
ede5c346-20a0-49a0-9a02-b3f76dd6a3e3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.approve	2026-09-29 15:06:10.650094+02
c92ff25b-b575-45eb-b875-0b28554b29e3	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	cash-bank-expense.print	2026-09-29 15:06:10.650094+02
75b9cd20-6980-4d3b-9bdf-4fc0fd48f6e0	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.read	2026-09-29 15:06:10.650094+02
e1fe82f0-b0e3-4af8-abb7-cc10f5cbd39e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.create	2026-09-29 15:06:10.650094+02
6276ab13-a5d0-4f90-b74c-1d4978cbc0dc	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.edit	2026-09-29 15:06:10.650094+02
50712915-3635-46a6-b3b4-6a531c046552	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.delete	2026-09-29 15:06:10.650094+02
51b2d951-0e26-4568-b160-640671eae09b	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.approve	2026-09-29 15:06:10.650094+02
9ec57cba-a818-4824-94c8-2b38fd8f7918	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	purchase-register.print	2026-09-29 15:06:10.650094+02
dc3c0f75-7f8e-4c49-b56a-ea2626e7199f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.read	2026-09-29 15:06:10.650094+02
677092b4-a1c1-4521-b538-5ebe72394033	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.create	2026-09-29 15:06:10.650094+02
6171d791-11fd-41d3-a818-cf3758805f7c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.edit	2026-09-29 15:06:10.650094+02
5f08cbb9-d1ca-49bb-9c84-c08cc1249879	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.delete	2026-09-29 15:06:10.650094+02
749a4d7a-154b-4664-a981-99abf1ecd80e	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.approve	2026-09-29 15:06:10.650094+02
bc57ad5a-87e3-4504-a554-a0ad4d058e7f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	sales-register.print	2026-09-29 15:06:10.650094+02
2e153b9b-0111-4a9d-95e0-c482e9a20a3c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.read	2026-09-29 15:06:10.650094+02
b968edea-f41a-4d18-ba80-e4274a3c2ac5	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.create	2026-09-29 15:06:10.650094+02
5f629701-5967-431f-baef-1d952d878cc6	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.edit	2026-09-29 15:06:10.650094+02
4a65ee94-32cb-497f-9cee-3ab87698a280	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.delete	2026-09-29 15:06:10.650094+02
0a37c764-8751-4274-8c5d-8e89d6fecf20	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.approve	2026-09-29 15:06:10.650094+02
067bb8a5-bedc-4fd1-8c20-1f691443ddfd	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	supplier-statement.print	2026-09-29 15:06:10.650094+02
29f0f04c-f0c8-4b2c-b5ab-1dd54377411b	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.read	2026-09-29 15:06:10.650094+02
2302832a-2b6c-45fc-9913-475e75aa0bd6	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.create	2026-09-29 15:06:10.650094+02
7ba016e7-0196-4918-bfc9-c6c172e818b2	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.edit	2026-09-29 15:06:10.650094+02
88ab26e0-d08d-451b-a5ff-8b63f9d04d50	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.delete	2026-09-29 15:06:10.650094+02
5564c877-b09e-4604-b9f0-c9850781987f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.approve	2026-09-29 15:06:10.650094+02
ff5cd7ab-f973-4dc4-9d1c-c1ca1eee67e2	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	customer-statement.print	2026-09-29 15:06:10.650094+02
cd9dbde5-9fda-431d-84f4-91bb6ddb1d4f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.read	2026-09-29 15:06:10.650094+02
39e33ded-2ee1-411c-8b7d-9aaab3f3146d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.create	2026-09-29 15:06:10.650094+02
32560d46-c386-43b8-8472-8d65f6c7a4db	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.edit	2026-09-29 15:06:10.650094+02
6ee624ab-16d7-459e-8520-5b7b84a63d4c	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.delete	2026-09-29 15:06:10.650094+02
38a7a4b4-026a-4619-a35d-eee1ed5ef2b9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.approve	2026-09-29 15:06:10.650094+02
26729995-d6be-430c-a9b9-10298385bf57	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	labour-attendance-report.print	2026-09-29 15:06:10.650094+02
1ad9572e-d920-4dd6-8101-9129bd96e0af	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.read	2026-09-29 15:06:10.650094+02
0842d636-a8e2-4649-8394-2d59f853eb49	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.create	2026-09-29 15:06:10.650094+02
cf097bb5-8d47-44a6-8c7a-8be65071fa9f	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.edit	2026-09-29 15:06:10.650094+02
1fa5f11e-29b9-4409-ab42-41fba0aa75d9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.delete	2026-09-29 15:06:10.650094+02
8d5b6605-eec5-4f10-ac5c-3bf48f45e6b4	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.approve	2026-09-29 15:06:10.650094+02
6f98f736-0162-473a-b097-15738790e4c9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	pending-dispatch.print	2026-09-29 15:06:10.650094+02
cc4b6623-4deb-4848-b4e6-1d45f92a10c8	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.read	2026-09-29 15:06:10.650094+02
01f72faa-c4ca-4ec4-89ca-78881226f3a4	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.create	2026-09-29 15:06:10.650094+02
e252a4b3-acbf-49be-aafa-4024abdfde08	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.edit	2026-09-29 15:06:10.650094+02
1831f49d-4467-4bb9-aca8-d48abfaa74c7	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.delete	2026-09-29 15:06:10.650094+02
ed45fec2-f45d-41ac-a10e-eda541729241	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.approve	2026-09-29 15:06:10.650094+02
100a5600-161e-441a-99b5-ed11d1909b46	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	profit-loss.print	2026-09-29 15:06:10.650094+02
7e4091df-89f0-4110-b345-40d7d23aed65	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.read	2026-09-29 15:06:10.650094+02
c3434b65-8600-46fd-aae6-3576e11621b9	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.create	2026-09-29 15:06:10.650094+02
f3d237c2-5422-4eab-87aa-7403058e3061	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.edit	2026-09-29 15:06:10.650094+02
ace24801-ef5b-4b33-b07f-d3dbf3d3cb50	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.delete	2026-09-29 15:06:10.650094+02
8b2fa05a-133a-44e3-a521-6f481eb07b76	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.approve	2026-09-29 15:06:10.650094+02
fab5d836-f361-4bdb-8d8d-d0f7a24fb87d	6b73ddd2-4015-4cea-98a4-1ee9876dd4c7	outstanding.print	2026-09-29 15:06:10.650094+02
76d887c5-45d1-4c75-ba2a-53dd2fa26bcc	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.read	2026-09-29 15:10:12.051027+02
9a0cae96-210a-4a61-b328-3c4fad00d25e	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.create	2026-09-29 15:10:12.051027+02
65b89111-dbaf-41d1-b513-ad3bea0e4164	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.edit	2026-09-29 15:10:12.051027+02
a4208c1e-fa60-4f73-b27b-ac1e1a9cd84d	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.delete	2026-09-29 15:10:12.051027+02
95ad0404-3d54-45d4-8f63-6b731549c3b0	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.approve	2026-09-29 15:10:12.051027+02
6f3d7575-fc2f-49f1-8a9a-8e7347823f57	bbe83a08-601a-4179-933f-99c87fdc5fe7	dashboard.print	2026-09-29 15:10:12.051027+02
94630e2d-1095-4b8f-9b21-aaca529f948c	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.read	2026-09-29 15:10:12.051027+02
23cb6db2-1e48-409c-b642-2834d1407888	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.create	2026-09-29 15:10:12.051027+02
38c12d7e-1b48-4171-8ed7-1ffa968b01fd	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.edit	2026-09-29 15:10:12.051027+02
855dd2c2-77b2-41a0-81d7-494b45252d1e	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.delete	2026-09-29 15:10:12.051027+02
d7371c78-6777-440c-b9e8-251e924fbaca	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.approve	2026-09-29 15:10:12.051027+02
be5f9953-23d5-4f1e-be0f-aedcd5cdb225	bbe83a08-601a-4179-933f-99c87fdc5fe7	organization.print	2026-09-29 15:10:12.051027+02
4c0813ae-e806-432a-880d-fa446defdc13	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.read	2026-09-29 15:10:12.051027+02
fcfda156-1fe3-4d48-81f0-2be3ec0ccf98	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.create	2026-09-29 15:10:12.051027+02
26cab09b-5e49-4071-acb1-0666a647a52f	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.edit	2026-09-29 15:10:12.051027+02
011271d7-061c-4263-b1e5-77cb3ffdc067	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.delete	2026-09-29 15:10:12.051027+02
1d5dccd8-1d98-4149-8c88-c2f7d070d471	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.approve	2026-09-29 15:10:12.051027+02
e682c8ee-50c5-4ce1-8d53-000d16b9d20e	bbe83a08-601a-4179-933f-99c87fdc5fe7	item.print	2026-09-29 15:10:12.051027+02
db2c370b-aeca-47dd-aff7-4f1b7a4ca1db	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.read	2026-09-29 15:10:12.051027+02
8cf51480-5bf7-4e8c-a149-93f862875ae1	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.create	2026-09-29 15:10:12.051027+02
d8143d0c-0caa-40e4-b706-5a256c2c8eec	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.edit	2026-09-29 15:10:12.051027+02
29e31d21-8f9c-4849-ba9c-019d527ab341	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.delete	2026-09-29 15:10:12.051027+02
05feecda-8165-4fc0-83e3-257044f8242b	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.approve	2026-09-29 15:10:12.051027+02
65bdeb1b-384b-45c4-a708-1c48244217b7	bbe83a08-601a-4179-933f-99c87fdc5fe7	gunnybag.print	2026-09-29 15:10:12.051027+02
b0887ade-c387-4c6f-94b3-7c47b208c474	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.read	2026-09-29 15:10:12.051027+02
22430155-4281-4e0a-ac71-8d0502b27413	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.create	2026-09-29 15:10:12.051027+02
831d0fad-5d54-4684-8e0c-c4cb4ea1e933	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.edit	2026-09-29 15:10:12.051027+02
a1999f8c-b08a-46e1-9d92-d58f950ccf9c	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.delete	2026-09-29 15:10:12.051027+02
8a036e11-a56c-42a4-8bd6-083e55b9829f	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.approve	2026-09-29 15:10:12.051027+02
e521f83f-3a2a-49fd-8917-26a392471a9b	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier.print	2026-09-29 15:10:12.051027+02
5ea7162f-8b39-4313-94ce-e4eac6da5ca6	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.read	2026-09-29 15:10:12.051027+02
f4b1facd-8c13-4e8e-9e60-34b45ea10f9e	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.create	2026-09-29 15:10:12.051027+02
d81d3cb3-41c7-4c9c-973e-b1a6d8777c18	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.edit	2026-09-29 15:10:12.051027+02
93338091-ed5a-490e-913a-3a817547c019	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.delete	2026-09-29 15:10:12.051027+02
24d68e42-dd4e-430b-859c-ed24bb26afc3	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.approve	2026-09-29 15:10:12.051027+02
42c3245a-69cc-4485-8e6c-837b6a612dee	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer.print	2026-09-29 15:10:12.051027+02
95ed2dbe-c420-4c48-b540-d4bc0c757c5f	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.read	2026-09-29 15:10:12.051027+02
842c7053-99eb-4491-ac35-987f1d7d1a41	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.create	2026-09-29 15:10:12.051027+02
c5db328d-7e0e-45c7-9e74-30a193be0d7a	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.edit	2026-09-29 15:10:12.051027+02
86c139e2-ef08-499c-b69d-5719f158f77d	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.delete	2026-09-29 15:10:12.051027+02
e993cfe9-ac4b-49e6-9a04-10e47e791725	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.approve	2026-09-29 15:10:12.051027+02
7dc987c2-9dc9-4e75-9a6f-6eee6d1ac3e0	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour.print	2026-09-29 15:10:12.051027+02
5fa18a08-6069-4f38-96ad-d3c82d4e0d85	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.read	2026-09-29 15:10:12.051027+02
fe06a655-6270-4889-8f14-b33670a60bce	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.create	2026-09-29 15:10:12.051027+02
14965894-0491-4a8a-a399-7238abab3914	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.edit	2026-09-29 15:10:12.051027+02
aa1314b6-43e6-480f-9358-d845eea88548	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.delete	2026-09-29 15:10:12.051027+02
976efb7b-5eb1-4578-85f9-99768bada0c2	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.approve	2026-09-29 15:10:12.051027+02
377116c9-791b-4c01-a681-d8a84f74aa51	bbe83a08-601a-4179-933f-99c87fdc5fe7	bagpurchase.print	2026-09-29 15:10:12.051027+02
f0f3f95e-cc47-43f6-afeb-7b4dfafc0391	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.read	2026-09-29 15:10:12.051027+02
2f2ae781-5870-4be8-ac5e-634ada73bb62	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.create	2026-09-29 15:10:12.051027+02
5bad68f4-8d66-418c-b8bc-2282462f59c4	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.edit	2026-09-29 15:10:12.051027+02
b55bbcf5-1031-4ec1-8c22-7bf13d55632a	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.delete	2026-09-29 15:10:12.051027+02
d17603bc-7f09-480a-b25a-25902fb922e2	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.approve	2026-09-29 15:10:12.051027+02
03dd0f59-e859-43b6-bb1d-5a81822b869b	bbe83a08-601a-4179-933f-99c87fdc5fe7	roles.print	2026-09-29 15:10:12.051027+02
7cfcaf23-b031-4257-9fdc-6dff0b392af9	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.read	2026-09-29 15:10:12.051027+02
3a162b6b-fa7a-4f9e-84af-1e98736f0e2b	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.create	2026-09-29 15:10:12.051027+02
68d2cb78-4661-4d06-aabb-fcf01e8115b4	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.edit	2026-09-29 15:10:12.051027+02
5aec8cb3-85c0-4023-9a56-58d1f1d7d14c	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.delete	2026-09-29 15:10:12.051027+02
1bebe995-5ddc-4682-a740-194c5618eef7	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.approve	2026-09-29 15:10:12.051027+02
d0796180-2e4c-4dcd-b3b6-6f4ba0a98bec	bbe83a08-601a-4179-933f-99c87fdc5fe7	users.print	2026-09-29 15:10:12.051027+02
4de89a38-7ad0-4ca7-a563-d5d953f7294b	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.read	2026-09-29 15:10:12.051027+02
fc248089-af20-4ecf-b32d-ac44b7997182	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.create	2026-09-29 15:10:12.051027+02
927f4b1e-c0be-4712-a43d-90bd6810a938	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.edit	2026-09-29 15:10:12.051027+02
fc743de8-6e13-41d4-9da9-a1e0200fed06	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.delete	2026-09-29 15:10:12.051027+02
56c0fb62-6fec-4ed1-a876-56cdaa796739	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.approve	2026-09-29 15:10:12.051027+02
5e7891d5-c4f1-4106-b4b3-d07da890df69	bbe83a08-601a-4179-933f-99c87fdc5fe7	user-permission.print	2026-09-29 15:10:12.051027+02
620b1d17-2474-45f9-852b-24e8b7e3846c	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.read	2026-09-29 15:10:12.051027+02
443d1214-cfdc-4a35-8c37-0d0aa47abf00	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.create	2026-09-29 15:10:12.051027+02
3dea34bc-26e2-4da7-84bb-b55cbe97ca37	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.edit	2026-09-29 15:10:12.051027+02
96f6dd33-c717-4bfb-8e55-45cc330f0ad1	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.delete	2026-09-29 15:10:12.051027+02
05027d78-2f3e-4ae8-b462-9c07b6a7ba69	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.approve	2026-09-29 15:10:12.051027+02
5c19f6db-1b8a-484f-a38c-78909bb9a328	bbe83a08-601a-4179-933f-99c87fdc5fe7	branches.print	2026-09-29 15:10:12.051027+02
62252fb6-93d7-4762-aeb8-1e13f571d4fd	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.read	2026-09-29 15:10:12.051027+02
6dd5e6ab-4446-4b64-9ac2-9756b3ec1856	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.create	2026-09-29 15:10:12.051027+02
5bcc7e68-ebd8-4ee7-ac6b-79dbd9fa1b13	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.edit	2026-09-29 15:10:12.051027+02
f5802196-9ac0-4a4e-80d2-79a96e0180e7	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.delete	2026-09-29 15:10:12.051027+02
d549b9eb-d4b8-42bf-9450-62ef288510d3	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.approve	2026-09-29 15:10:12.051027+02
6fabd0ea-65e1-40e6-8ee0-007593d619f8	bbe83a08-601a-4179-933f-99c87fdc5fe7	branch-master.print	2026-09-29 15:10:12.051027+02
65fc576d-2d77-4761-863d-a4c4c7494624	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.read	2026-09-29 15:10:12.051027+02
9eddf87c-3dfe-45f9-ae1d-0db0d62f892c	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.create	2026-09-29 15:10:12.051027+02
72bbdfa4-1d26-49ec-ba0e-a3a2410a05c0	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.edit	2026-09-29 15:10:12.051027+02
dc7bae69-435a-4ae9-8c93-2eb201a64226	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.delete	2026-09-29 15:10:12.051027+02
0c6890f6-6216-44f3-92ba-5c3a79aa450d	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.approve	2026-09-29 15:10:12.051027+02
cba12d50-27a8-4c39-9ae0-7829c9dc8c4f	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-order.print	2026-09-29 15:10:12.051027+02
52813fee-cf46-44d5-acc1-f74d3b6e3067	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.read	2026-09-29 15:10:12.051027+02
fc51807d-9e6d-40eb-ad27-019b334ba7a1	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.create	2026-09-29 15:10:12.051027+02
8b5fc2f8-9252-41d9-9282-0e3a3e6191d2	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.edit	2026-09-29 15:10:12.051027+02
3ef54783-9c1b-4a5d-b4bf-8fe02ae10aed	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.delete	2026-09-29 15:10:12.051027+02
39759f5f-1b40-44ad-b8bb-ef77704640a5	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.approve	2026-09-29 15:10:12.051027+02
9d770059-f8b1-4240-b619-983bd5d6c450	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-invoice.print	2026-09-29 15:10:12.051027+02
27f9dd6f-247f-4c65-828c-1594ee13f182	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.read	2026-09-29 15:10:12.051027+02
4d608c84-077e-42d8-8f65-d5cc9b947c7d	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.create	2026-09-29 15:10:12.051027+02
26181548-cd5c-4e30-ada9-75130d3f1765	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.edit	2026-09-29 15:10:12.051027+02
ce2ccb19-5004-46c5-bf7a-bc744ef02b51	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.delete	2026-09-29 15:10:12.051027+02
7275cf94-4b01-4443-9960-c47f7201c750	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.approve	2026-09-29 15:10:12.051027+02
2939f472-056c-46a7-af82-9a32f51f0f81	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales.print	2026-09-29 15:10:12.051027+02
c8a2d6d9-c937-40d0-aa73-a33a9e4a29ad	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.read	2026-09-29 15:10:12.051027+02
c1e52800-6532-4dc0-9ae4-1e6f5d302bd8	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.create	2026-09-29 15:10:12.051027+02
2a2def92-1743-4fad-bef6-0d612ee4cc08	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.edit	2026-09-29 15:10:12.051027+02
566fc27b-f604-4e04-af37-4f3a4dac566a	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.delete	2026-09-29 15:10:12.051027+02
db79148f-2ee5-4df1-a7ee-e1e239216f64	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.approve	2026-09-29 15:10:12.051027+02
9adf52a4-3624-4651-8e9e-fc8e5f20ca78	bbe83a08-601a-4179-933f-99c87fdc5fe7	loading-dispatch.print	2026-09-29 15:10:12.051027+02
94aec139-18d5-463b-b65e-3bab477e5570	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.read	2026-09-29 15:10:12.051027+02
a2251b67-c25c-47ea-afe3-5449db0f5afd	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.create	2026-09-29 15:10:12.051027+02
b863bb14-a148-4210-b0cc-effaebc6ef7a	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.edit	2026-09-29 15:10:12.051027+02
c7d9be7d-e846-493d-92a9-9159b21cff72	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.delete	2026-09-29 15:10:12.051027+02
5ae75cce-49e5-4557-b044-4b31dd192030	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.approve	2026-09-29 15:10:12.051027+02
cefb13e6-03b2-4b8a-b56b-3cf08f9a2261	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-receipt.print	2026-09-29 15:10:12.051027+02
2c1c4b83-d344-4e5e-90e8-f1fc96d803b8	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.read	2026-09-29 15:10:12.051027+02
6dfd8991-2c7f-48e3-9ee6-aac253007a7f	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.create	2026-09-29 15:10:12.051027+02
8ced56eb-937f-4a6e-98d9-a6d4637462d7	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.edit	2026-09-29 15:10:12.051027+02
1509c2d4-4327-4b1e-a243-5100a9f58d54	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.delete	2026-09-29 15:10:12.051027+02
9654083a-5115-4058-bd70-a37165590fae	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.approve	2026-09-29 15:10:12.051027+02
baae76c8-683b-46b0-813e-10e4e15b84bc	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-payment.print	2026-09-29 15:10:12.051027+02
a847fbb2-bd09-4e65-be85-4bb99a385194	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.read	2026-09-29 15:10:12.051027+02
35993d87-9953-4e5e-ab7d-fe5d12253071	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.create	2026-09-29 15:10:12.051027+02
0746d2b4-c6ac-4617-b619-07d0c82af96b	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.edit	2026-09-29 15:10:12.051027+02
a8e9287c-547d-47a2-a424-cee26430a942	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.delete	2026-09-29 15:10:12.051027+02
77b8ab85-8e27-494a-b6ce-94b973dfdc17	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.approve	2026-09-29 15:10:12.051027+02
2466d03a-0980-49f4-814c-ef8791bedee2	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance.print	2026-09-29 15:10:12.051027+02
f6e98af4-1c0b-4646-a743-01aba70a9bfa	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.read	2026-09-29 15:10:12.051027+02
7851f627-d628-4b8b-8dd3-42b5244f97e3	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.create	2026-09-29 15:10:12.051027+02
d7ae54b7-50dc-4350-809c-03a48ee71b5f	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.edit	2026-09-29 15:10:12.051027+02
4e63ea9c-1643-4fbd-aaa6-3fd687249eb0	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.delete	2026-09-29 15:10:12.051027+02
0400c68a-c7ec-429c-be23-35bae7537433	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.approve	2026-09-29 15:10:12.051027+02
8cc53b71-d84f-4acb-9fd1-9823699a14ec	bbe83a08-601a-4179-933f-99c87fdc5fe7	cash-bank-expense.print	2026-09-29 15:10:12.051027+02
8712e6e8-016c-49b7-b1a6-d939fc3e1c51	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.read	2026-09-29 15:10:12.051027+02
fa29d5d2-7c4c-4e71-92ca-c42674956846	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.create	2026-09-29 15:10:12.051027+02
26ebc951-bb2f-48d4-b8e4-ee0736b4f1e4	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.edit	2026-09-29 15:10:12.051027+02
8ebce44c-5876-4abb-8e26-c5191af7939f	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.delete	2026-09-29 15:10:12.051027+02
dcdb963e-6aa1-4fc6-a2c2-709af8fdd949	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.approve	2026-09-29 15:10:12.051027+02
5dc334e2-207d-44ef-8047-39abc6bfa012	bbe83a08-601a-4179-933f-99c87fdc5fe7	purchase-register.print	2026-09-29 15:10:12.051027+02
641ec095-0913-4ae8-af5b-d56380b562b6	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.read	2026-09-29 15:10:12.051027+02
eea6b783-667b-4698-a9c9-e65e929328bf	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.create	2026-09-29 15:10:12.051027+02
93cc74ab-3749-499c-9974-2ea719ad5bca	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.edit	2026-09-29 15:10:12.051027+02
8a5fd116-8bdb-4a46-be3d-bb49d92ccde3	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.delete	2026-09-29 15:10:12.051027+02
74da93c9-1819-444d-adc0-7e90e5ba4b4d	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.approve	2026-09-29 15:10:12.051027+02
abf34ac4-744b-4823-b637-b1a40da0d3aa	bbe83a08-601a-4179-933f-99c87fdc5fe7	sales-register.print	2026-09-29 15:10:12.051027+02
0a4f5950-eada-4986-b6f0-e460881a0824	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.read	2026-09-29 15:10:12.051027+02
2daf8685-5020-4527-adfb-9ff21b00500a	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.create	2026-09-29 15:10:12.051027+02
ea8bb0d1-cb5d-4d59-917c-9c8d70c906f2	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.edit	2026-09-29 15:10:12.051027+02
7232f408-74f3-46d8-ba40-cdd3db0073ae	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.delete	2026-09-29 15:10:12.051027+02
3f31cc4a-fe8b-454a-97a8-494596281da7	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.approve	2026-09-29 15:10:12.051027+02
2d9e1906-99b3-4c35-9feb-99c1fa2f5234	bbe83a08-601a-4179-933f-99c87fdc5fe7	supplier-statement.print	2026-09-29 15:10:12.051027+02
b814f6db-c84c-4382-8c5f-4485cb3eeff3	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.read	2026-09-29 15:10:12.051027+02
4c7e6f94-5c33-46b8-8409-065cde66141c	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.create	2026-09-29 15:10:12.051027+02
49a28ca0-803a-494a-bb2c-e3d0fd88e052	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.edit	2026-09-29 15:10:12.051027+02
212b9b4d-3905-487b-93bc-0f30692022be	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.delete	2026-09-29 15:10:12.051027+02
69cdf2f3-3e2c-45f1-b80c-61eaf9cd34e3	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.approve	2026-09-29 15:10:12.051027+02
207ba105-f274-498e-a6fc-e29dd0274710	bbe83a08-601a-4179-933f-99c87fdc5fe7	customer-statement.print	2026-09-29 15:10:12.051027+02
b4974bac-88f0-49e7-8393-c8612442143e	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.read	2026-09-29 15:10:12.051027+02
0113b7d9-ae79-4673-a38e-ef16adf2e244	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.create	2026-09-29 15:10:12.051027+02
0490e4df-8511-42c4-8200-59a7d16b0785	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.edit	2026-09-29 15:10:12.051027+02
a5abe4c8-4432-48d5-be09-59ab1b55c513	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.delete	2026-09-29 15:10:12.051027+02
635768be-b63d-4f1b-b9c1-565160104119	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.approve	2026-09-29 15:10:12.051027+02
ad478560-4cad-46b3-9c06-93873e38ca6e	bbe83a08-601a-4179-933f-99c87fdc5fe7	labour-attendance-report.print	2026-09-29 15:10:12.051027+02
1ffda136-beb8-4eae-b66f-4d39e57f51b5	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.read	2026-09-29 15:10:12.051027+02
8d3971e1-9380-4d0b-a643-a02cb28e6313	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.create	2026-09-29 15:10:12.051027+02
97db68bc-4631-4eba-8771-7b2ba9dbee72	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.edit	2026-09-29 15:10:12.051027+02
65df0c30-dc77-406b-9d02-405cff78d0d7	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.delete	2026-09-29 15:10:12.051027+02
7e058dba-c782-4855-9de8-9e68dd8e51a1	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.approve	2026-09-29 15:10:12.051027+02
11bbe867-c381-473b-8998-48019d1d6c73	bbe83a08-601a-4179-933f-99c87fdc5fe7	pending-dispatch.print	2026-09-29 15:10:12.051027+02
eae72e8a-e944-4365-bf88-c93d0370ad91	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.read	2026-09-29 15:10:12.051027+02
66ab33d9-8065-471d-af86-00028e13d459	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.create	2026-09-29 15:10:12.051027+02
ca875010-8fc4-4533-85f1-16d1d1869d3d	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.edit	2026-09-29 15:10:12.051027+02
b947780f-4c4f-4a05-9f39-7fed0a66f34e	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.delete	2026-09-29 15:10:12.051027+02
00260d27-5e11-450a-bffd-895501b5c3b3	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.approve	2026-09-29 15:10:12.051027+02
dab36f13-f4d3-497c-8690-e3602eacbad9	bbe83a08-601a-4179-933f-99c87fdc5fe7	profit-loss.print	2026-09-29 15:10:12.051027+02
12c8e4e0-8505-4904-828b-8201cc4f8d24	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.read	2026-09-29 15:10:12.051027+02
04bcfbd3-d613-4ca5-bf6c-bdc83f43fc59	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.create	2026-09-29 15:10:12.051027+02
5126c168-ffc2-4909-bc2a-81aab3c3f692	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.edit	2026-09-29 15:10:12.051027+02
2b67b61b-873d-4116-8f55-b9ec3ccc35cf	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.delete	2026-09-29 15:10:12.051027+02
e9caba1e-a1a6-4b99-80c3-7c118f62c5b5	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.approve	2026-09-29 15:10:12.051027+02
10e3b4fe-7546-439e-a2a6-a02aafe98d24	bbe83a08-601a-4179-933f-99c87fdc5fe7	outstanding.print	2026-09-29 15:10:12.051027+02
09c1b082-e71d-41e1-bc71-1b3c1c57249c	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.read	2026-09-29 15:11:05.516525+02
d2f6e776-5dfe-4b4a-8a79-acfd563415ae	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.create	2026-09-29 15:11:05.516525+02
58a38bd7-26cf-4ead-b886-6347bcc31167	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.edit	2026-09-29 15:11:05.516525+02
abf6efc8-fdfa-4aba-9b08-c98b96e7abc2	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.delete	2026-09-29 15:11:05.516525+02
06cbffb0-f7af-45e6-bf5b-2327b695cca7	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.approve	2026-09-29 15:11:05.516525+02
8bbb6222-848d-4189-9c81-9a8d39ce1e49	d753901c-ec63-4a77-8e30-338ef83b5127	dashboard.print	2026-09-29 15:11:05.516525+02
fc7346db-96dd-4115-bec1-be6ce95f950e	d753901c-ec63-4a77-8e30-338ef83b5127	organization.read	2026-09-29 15:11:05.516525+02
f101634f-84a7-4cc9-a05d-5a1e376c981e	d753901c-ec63-4a77-8e30-338ef83b5127	organization.create	2026-09-29 15:11:05.516525+02
35790a52-d146-4cab-83db-c9ac341d3cc5	d753901c-ec63-4a77-8e30-338ef83b5127	organization.edit	2026-09-29 15:11:05.516525+02
4f155f50-6346-4e21-9241-3da9db39802b	d753901c-ec63-4a77-8e30-338ef83b5127	organization.delete	2026-09-29 15:11:05.516525+02
b71b8cf4-616d-4cb9-99cd-03272888574d	d753901c-ec63-4a77-8e30-338ef83b5127	organization.approve	2026-09-29 15:11:05.516525+02
1c9710b7-201e-4eaa-b0d6-27f9ead5c769	d753901c-ec63-4a77-8e30-338ef83b5127	organization.print	2026-09-29 15:11:05.516525+02
b9fd0973-b2d0-42de-a0b3-1436dfa08dbf	d753901c-ec63-4a77-8e30-338ef83b5127	item.read	2026-09-29 15:11:05.516525+02
cd345504-f3b3-4d0a-8d38-aeb5ce08d91f	d753901c-ec63-4a77-8e30-338ef83b5127	item.create	2026-09-29 15:11:05.516525+02
7335d23f-e05a-457f-a364-701c7e5620d4	d753901c-ec63-4a77-8e30-338ef83b5127	item.edit	2026-09-29 15:11:05.516525+02
7b100fe3-4926-4905-873d-63e36d1bb26c	d753901c-ec63-4a77-8e30-338ef83b5127	item.delete	2026-09-29 15:11:05.516525+02
d5fa8dce-57ac-484b-ac6c-a47a16c65d17	d753901c-ec63-4a77-8e30-338ef83b5127	item.approve	2026-09-29 15:11:05.516525+02
193f3f61-80ff-4c7a-81b4-4b0ca511e1f4	d753901c-ec63-4a77-8e30-338ef83b5127	item.print	2026-09-29 15:11:05.516525+02
77d9010c-3ab9-4a1f-b699-13027d51d217	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.read	2026-09-29 15:11:05.516525+02
1a9d67fe-6275-4d85-954e-2d1149af3c12	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.create	2026-09-29 15:11:05.516525+02
4a493e4c-f928-41d5-a4f3-7b8b7689a8be	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.edit	2026-09-29 15:11:05.516525+02
d74eb633-8fe7-44f0-8e43-0f623756dc33	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.delete	2026-09-29 15:11:05.516525+02
cacee63a-fe38-4cd7-bedb-e5a6f9d5db7f	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.approve	2026-09-29 15:11:05.516525+02
18446b89-acb3-4184-9c51-34287939f25f	d753901c-ec63-4a77-8e30-338ef83b5127	gunnybag.print	2026-09-29 15:11:05.516525+02
c3689ca0-94f5-455c-9ace-d35f338ade65	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.read	2026-09-29 15:11:05.516525+02
cf9325b7-5aee-48d1-98b3-91681b17bb4d	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.create	2026-09-29 15:11:05.516525+02
9558aff8-3ad6-4faf-97c4-8275df3a31be	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.edit	2026-09-29 15:11:05.516525+02
b91676d3-0ae8-4197-b0fc-2bacbfcb8fc2	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.delete	2026-09-29 15:11:05.516525+02
2de9bed0-8119-4214-bf61-b8e9b5a9a468	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.approve	2026-09-29 15:11:05.516525+02
de03d792-9e1d-439c-ab66-8f3c01f5f0c6	d753901c-ec63-4a77-8e30-338ef83b5127	supplier.print	2026-09-29 15:11:05.516525+02
e6ab2154-139c-4f17-b4de-8ff136069381	d753901c-ec63-4a77-8e30-338ef83b5127	customer.read	2026-09-29 15:11:05.516525+02
629dffe8-99a3-4dca-8fd8-2c67b34ffa72	d753901c-ec63-4a77-8e30-338ef83b5127	customer.create	2026-09-29 15:11:05.516525+02
0d2a84f6-3a19-450f-87b4-b844656dbe67	d753901c-ec63-4a77-8e30-338ef83b5127	customer.edit	2026-09-29 15:11:05.516525+02
6b28c682-9f12-4037-86d2-a4bff73f7d8d	d753901c-ec63-4a77-8e30-338ef83b5127	customer.delete	2026-09-29 15:11:05.516525+02
2e73d5fd-c707-44a7-9fe7-dfdd8b157fa2	d753901c-ec63-4a77-8e30-338ef83b5127	customer.approve	2026-09-29 15:11:05.516525+02
7ba9f618-1055-41d9-8381-07e77ba14f19	d753901c-ec63-4a77-8e30-338ef83b5127	customer.print	2026-09-29 15:11:05.516525+02
3187f53f-8c91-4b49-8fab-107fac27b244	d753901c-ec63-4a77-8e30-338ef83b5127	labour.read	2026-09-29 15:11:05.516525+02
5cd09a65-cbcc-4a1a-81bd-d793934b82b6	d753901c-ec63-4a77-8e30-338ef83b5127	labour.create	2026-09-29 15:11:05.516525+02
97caa4fc-51e3-49c3-8c5d-dcbaa41cd52a	d753901c-ec63-4a77-8e30-338ef83b5127	labour.edit	2026-09-29 15:11:05.516525+02
bf992f08-feb1-4ce6-ba36-b50fd3bf23cd	d753901c-ec63-4a77-8e30-338ef83b5127	labour.delete	2026-09-29 15:11:05.516525+02
b752ec08-acb4-4f51-b51e-3a0d0495dc3b	d753901c-ec63-4a77-8e30-338ef83b5127	labour.approve	2026-09-29 15:11:05.516525+02
479700f7-1874-4762-8b81-42d1104b42fe	d753901c-ec63-4a77-8e30-338ef83b5127	labour.print	2026-09-29 15:11:05.516525+02
fe4b4d1f-a9df-4082-aa3a-a207aef47604	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.read	2026-09-29 15:11:05.516525+02
936ced5b-6fb7-451f-b0c5-f5b24fbf349e	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.create	2026-09-29 15:11:05.516525+02
4607a826-89c2-4373-b2a1-da4fbb71dc2d	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.edit	2026-09-29 15:11:05.516525+02
b7a698f8-2dd8-4e51-aa5a-5669cecec0bf	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.delete	2026-09-29 15:11:05.516525+02
ec40df6e-3669-4f9b-bab3-ae81d2cf9ebc	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.approve	2026-09-29 15:11:05.516525+02
e217a845-3da9-4395-8940-e09a5e3610b9	d753901c-ec63-4a77-8e30-338ef83b5127	bagpurchase.print	2026-09-29 15:11:05.516525+02
70532e3b-8750-403c-adfc-b494afe2a56f	d753901c-ec63-4a77-8e30-338ef83b5127	roles.read	2026-09-29 15:11:05.516525+02
17647761-a71c-4e13-bc08-7eea60f47b43	d753901c-ec63-4a77-8e30-338ef83b5127	roles.create	2026-09-29 15:11:05.516525+02
de484d2a-d6ca-4f1f-8b4e-46fb612a575c	d753901c-ec63-4a77-8e30-338ef83b5127	roles.edit	2026-09-29 15:11:05.516525+02
768fd041-eb7b-4e6a-9eab-9e7a2fc86f5f	d753901c-ec63-4a77-8e30-338ef83b5127	roles.delete	2026-09-29 15:11:05.516525+02
1e5507f8-e6c3-476e-9d00-3b17c0ca84b9	d753901c-ec63-4a77-8e30-338ef83b5127	roles.approve	2026-09-29 15:11:05.516525+02
b7ff6ce3-fed7-4525-93f8-8d05faedbee2	d753901c-ec63-4a77-8e30-338ef83b5127	roles.print	2026-09-29 15:11:05.516525+02
5722d60d-55b7-41d0-b398-9192f6d5732d	d753901c-ec63-4a77-8e30-338ef83b5127	users.read	2026-09-29 15:11:05.516525+02
089394b9-7589-4e39-8055-0c2e88a0df84	d753901c-ec63-4a77-8e30-338ef83b5127	users.create	2026-09-29 15:11:05.516525+02
d12364f5-e3e1-4682-99e6-381ed0175bba	d753901c-ec63-4a77-8e30-338ef83b5127	users.edit	2026-09-29 15:11:05.516525+02
a4892aac-cbd3-46a5-8197-8bab676339d1	d753901c-ec63-4a77-8e30-338ef83b5127	users.delete	2026-09-29 15:11:05.516525+02
a5c5e7ad-1880-40bf-888a-e7b615ae308f	d753901c-ec63-4a77-8e30-338ef83b5127	users.approve	2026-09-29 15:11:05.516525+02
75fc209d-1cb3-48cb-97a6-90e565d0d564	d753901c-ec63-4a77-8e30-338ef83b5127	users.print	2026-09-29 15:11:05.516525+02
138102d9-d4ce-4e75-b93d-7dc1137b5ea2	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.read	2026-09-29 15:11:05.516525+02
0fcfef35-a087-4837-b095-8bc0b6542f68	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.create	2026-09-29 15:11:05.516525+02
01614df8-5f91-4f4c-8c5b-26d76b85359b	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.edit	2026-09-29 15:11:05.516525+02
194a2e31-efdf-40c6-a519-510813796dd9	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.delete	2026-09-29 15:11:05.516525+02
6c2202c4-2235-44f4-9bd9-92eacc8b5a6d	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.approve	2026-09-29 15:11:05.516525+02
78b78266-2646-45c9-a8f5-f6399a761da4	d753901c-ec63-4a77-8e30-338ef83b5127	user-permission.print	2026-09-29 15:11:05.516525+02
213dffb0-9341-4225-92a5-379af074d198	d753901c-ec63-4a77-8e30-338ef83b5127	branches.read	2026-09-29 15:11:05.516525+02
4183b996-fae4-4c37-ac2b-a8fdb8b6aabf	d753901c-ec63-4a77-8e30-338ef83b5127	branches.create	2026-09-29 15:11:05.516525+02
7b269aae-b5f2-448d-bf32-fa5d0bffbe23	d753901c-ec63-4a77-8e30-338ef83b5127	branches.edit	2026-09-29 15:11:05.516525+02
9f40c17f-0a14-4975-a45f-9fc0cb542abe	d753901c-ec63-4a77-8e30-338ef83b5127	branches.delete	2026-09-29 15:11:05.516525+02
be8c7964-021b-4e02-a7f7-be0e83fbd6af	d753901c-ec63-4a77-8e30-338ef83b5127	branches.approve	2026-09-29 15:11:05.516525+02
8bdad29f-4992-4a98-85a0-7bde82f4472f	d753901c-ec63-4a77-8e30-338ef83b5127	branches.print	2026-09-29 15:11:05.516525+02
bf12f1d2-a8ae-47a3-84a5-77aced9e3f5e	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.read	2026-09-29 15:11:05.516525+02
8455c6f3-d4ca-4235-9434-cf848bb134cf	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.create	2026-09-29 15:11:05.516525+02
052dc83c-6848-446b-a11b-6e1e45e89a70	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.edit	2026-09-29 15:11:05.516525+02
a62eec3f-3768-4926-ab5a-6f4d1c21a8c9	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.delete	2026-09-29 15:11:05.516525+02
238653e5-4fbf-4d2f-a6bd-7941f79b883a	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.approve	2026-09-29 15:11:05.516525+02
86eb228d-732e-49cc-aeee-dd0197bb7c69	d753901c-ec63-4a77-8e30-338ef83b5127	branch-master.print	2026-09-29 15:11:05.516525+02
b63eff5f-0405-4857-9403-542d3bb623a1	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.read	2026-09-29 15:11:05.516525+02
334154e8-8204-472b-8860-fbb0924db5cc	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.create	2026-09-29 15:11:05.516525+02
d1fd6b83-8f8c-45ca-8eec-b351eb229dba	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.edit	2026-09-29 15:11:05.516525+02
dd4d99bd-e3f9-46d6-836f-6a23e219f8cd	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.delete	2026-09-29 15:11:05.516525+02
b3981161-628b-4e36-9a48-eaf6ee3b3d14	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.approve	2026-09-29 15:11:05.516525+02
280009a9-0e3e-463e-9232-77b0bcee4abc	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-order.print	2026-09-29 15:11:05.516525+02
fa652925-d039-46ec-8f56-701ddbebb0c8	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.read	2026-09-29 15:11:05.516525+02
d45ff787-d553-4ef9-b6c2-ba7be1e8b10d	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.create	2026-09-29 15:11:05.516525+02
1edf1a66-9835-4116-b91e-217ced1aaf32	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.edit	2026-09-29 15:11:05.516525+02
04498fb6-b97d-4565-8477-1f16401ec021	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.delete	2026-09-29 15:11:05.516525+02
da9ab4e8-c7d5-4159-a374-5fc47ea4e2ec	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.approve	2026-09-29 15:11:05.516525+02
193b3f20-4aa6-4fb7-9bde-2a8149a330e5	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-invoice.print	2026-09-29 15:11:05.516525+02
44dedc8b-f67a-4e8a-963a-4f453a0b5788	d753901c-ec63-4a77-8e30-338ef83b5127	sales.read	2026-09-29 15:11:05.516525+02
746a8caf-f031-4b9e-9644-838bae6f82e1	d753901c-ec63-4a77-8e30-338ef83b5127	sales.create	2026-09-29 15:11:05.516525+02
cb746574-b34a-4435-bd60-d576e393fae8	d753901c-ec63-4a77-8e30-338ef83b5127	sales.edit	2026-09-29 15:11:05.516525+02
0b8d642b-c0a2-410b-8ebe-344a1f5e12d0	d753901c-ec63-4a77-8e30-338ef83b5127	sales.delete	2026-09-29 15:11:05.516525+02
74a0b4f3-7fab-4a3c-8671-a8b82331ca3f	d753901c-ec63-4a77-8e30-338ef83b5127	sales.approve	2026-09-29 15:11:05.516525+02
becf9b88-e195-4596-afef-ad12cce06359	d753901c-ec63-4a77-8e30-338ef83b5127	sales.print	2026-09-29 15:11:05.516525+02
6f951ca5-702a-4bf2-9034-6ef1364365e2	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.read	2026-09-29 15:11:05.516525+02
4f8d9c3d-8649-4f70-8df0-651f9563f9ab	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.create	2026-09-29 15:11:05.516525+02
f5ea0fda-cf26-4d0e-bbaf-15730be16a87	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.edit	2026-09-29 15:11:05.516525+02
5b700c0c-217e-47c7-86dc-661eca8eb8d6	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.delete	2026-09-29 15:11:05.516525+02
143eacbf-40c9-43dc-bfe3-9e76a217f75a	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.approve	2026-09-29 15:11:05.516525+02
d2da0d49-dd84-40cd-90fa-ca168064edfd	d753901c-ec63-4a77-8e30-338ef83b5127	loading-dispatch.print	2026-09-29 15:11:05.516525+02
bd06c7b7-3c74-4eec-90ec-bb41719163ab	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.read	2026-09-29 15:11:05.516525+02
9585c54b-8aea-4d89-8095-e991104d3cbf	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.create	2026-09-29 15:11:05.516525+02
ca66e679-24e5-4cc6-ac49-f96f21b3b290	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.edit	2026-09-29 15:11:05.516525+02
735a6714-abfa-4b5d-86ae-6aa40876294d	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.delete	2026-09-29 15:11:05.516525+02
246ddeec-b8c1-41c0-83bc-967abe543e7d	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.approve	2026-09-29 15:11:05.516525+02
cd0b12c5-6240-4915-bcbf-174c8ccf6382	d753901c-ec63-4a77-8e30-338ef83b5127	customer-receipt.print	2026-09-29 15:11:05.516525+02
80fa7f1b-0d40-4df8-b7d3-6c3ad4090c96	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.read	2026-09-29 15:11:05.516525+02
30bba618-a20d-4f19-b5a6-bae5078c6bbe	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.create	2026-09-29 15:11:05.516525+02
6312b1ea-e5d4-429b-9d48-2ae9e77fa7ae	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.edit	2026-09-29 15:11:05.516525+02
d65c2ef8-0033-4c31-a706-51f53793607e	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.delete	2026-09-29 15:11:05.516525+02
df55a4c2-9a74-4f10-8b91-695fbdc4fb38	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.approve	2026-09-29 15:11:05.516525+02
e06b0ca7-4ffd-46bc-b790-543b332023b1	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-payment.print	2026-09-29 15:11:05.516525+02
a53b5cf6-3b39-487a-b773-bc94a1d7b377	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.read	2026-09-29 15:11:05.516525+02
58009c07-5b4f-4308-b26b-e0d54821bc57	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.create	2026-09-29 15:11:05.516525+02
935a3673-c7ce-42cb-a632-4de5e88cb951	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.edit	2026-09-29 15:11:05.516525+02
17abecdb-ce70-4e69-8dd0-8bd94e388fed	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.delete	2026-09-29 15:11:05.516525+02
a7ebb119-6ee9-47f4-bc11-6200f056630d	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.approve	2026-09-29 15:11:05.516525+02
456b09fe-9b27-4b8f-b8d3-44695141c9a5	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance.print	2026-09-29 15:11:05.516525+02
92a727f3-1629-4494-bfb6-6fb9dd5a22a7	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.read	2026-09-29 15:11:05.516525+02
acdf07b5-b34d-4716-9f8c-3a9d01dfe97b	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.create	2026-09-29 15:11:05.516525+02
ef630788-d4fc-4227-ac10-e3c12f9c7191	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.edit	2026-09-29 15:11:05.516525+02
dd981293-91f3-4b6e-8caa-f70d9d29d490	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.delete	2026-09-29 15:11:05.516525+02
b6a47eb5-820a-40ab-a7ed-07d98ccfe9c1	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.approve	2026-09-29 15:11:05.516525+02
8a45c9e6-22ea-4359-a0a4-696ea6d831c3	d753901c-ec63-4a77-8e30-338ef83b5127	cash-bank-expense.print	2026-09-29 15:11:05.516525+02
c396c265-dff5-4deb-b4aa-96cfb3451394	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.read	2026-09-29 15:11:05.516525+02
a55ea76f-36cc-4ebe-9440-976de0c8f9ed	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.create	2026-09-29 15:11:05.516525+02
8ae26228-9269-47bc-a6c5-ede045dfe21d	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.edit	2026-09-29 15:11:05.516525+02
856185ee-c587-4797-b17c-cce842efb35b	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.delete	2026-09-29 15:11:05.516525+02
32b8c9b6-d249-4223-b0b7-803a926c7f22	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.approve	2026-09-29 15:11:05.516525+02
0afdb7bf-700f-4f77-9598-3c5aa143066e	d753901c-ec63-4a77-8e30-338ef83b5127	purchase-register.print	2026-09-29 15:11:05.516525+02
dd654e05-cb18-4b89-9c26-2e039c6d100b	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.read	2026-09-29 15:11:05.516525+02
2cce0b83-a658-4a8a-ad39-d1293b73982a	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.create	2026-09-29 15:11:05.516525+02
d2de834b-53b1-4433-a6c3-40ccbfbb642e	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.edit	2026-09-29 15:11:05.516525+02
d7ea98f0-3d34-42ee-afd0-d4f5b28c87ee	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.delete	2026-09-29 15:11:05.516525+02
b7e852e5-8464-49d6-bff6-32ae254917f5	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.approve	2026-09-29 15:11:05.516525+02
8e6d6b75-acc7-40c5-a797-b7ac8d13bbbc	d753901c-ec63-4a77-8e30-338ef83b5127	sales-register.print	2026-09-29 15:11:05.516525+02
b1d9c008-4bff-4259-87a3-17e3d945f60c	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.read	2026-09-29 15:11:05.516525+02
8d94622e-b768-4a97-beb1-f1eaf520355b	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.create	2026-09-29 15:11:05.516525+02
4d0cae62-549d-4180-ad2d-52eb760b684e	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.edit	2026-09-29 15:11:05.516525+02
adf6dc5d-be78-4bc3-a532-feaa4b0eca84	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.delete	2026-09-29 15:11:05.516525+02
545fec41-de1b-4b12-a039-a93cdf7d94d7	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.approve	2026-09-29 15:11:05.516525+02
4c33c28a-dca0-4fa4-a536-c499c0c07680	d753901c-ec63-4a77-8e30-338ef83b5127	supplier-statement.print	2026-09-29 15:11:05.516525+02
c6b56d20-f596-4d72-9040-b9c1a1fca796	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.read	2026-09-29 15:11:05.516525+02
44b625c2-afef-4cb5-8b7e-dff820297346	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.create	2026-09-29 15:11:05.516525+02
3509706e-9933-49af-80fd-e7ebb23ce3fd	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.edit	2026-09-29 15:11:05.516525+02
345fecfd-881b-4d07-8ed9-c558573f2c00	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.delete	2026-09-29 15:11:05.516525+02
61ebefef-a43b-4e31-8c34-80f1fd45d831	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.approve	2026-09-29 15:11:05.516525+02
b74e3295-ea09-4daf-9026-21246dae7f17	d753901c-ec63-4a77-8e30-338ef83b5127	customer-statement.print	2026-09-29 15:11:05.516525+02
727ca8f0-c138-44a3-8a0b-ed33ba7cd5e3	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.read	2026-09-29 15:11:05.516525+02
881be4eb-002a-4c1c-b67a-14c9688f83a5	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.create	2026-09-29 15:11:05.516525+02
f4877984-f2a0-43ce-87c6-867f003a5b43	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.edit	2026-09-29 15:11:05.516525+02
746bf362-336c-427a-bb19-5a523f6a2c85	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.delete	2026-09-29 15:11:05.516525+02
b9e5f3c4-4deb-49ae-ac05-999fccd02527	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.approve	2026-09-29 15:11:05.516525+02
de294d6b-6a32-4c4d-bdd6-734f8cacc194	d753901c-ec63-4a77-8e30-338ef83b5127	labour-attendance-report.print	2026-09-29 15:11:05.516525+02
e14bf529-e55e-4afc-aa46-d18541e9e113	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.read	2026-09-29 15:11:05.516525+02
92a78eee-4e85-43eb-b7cd-e197928871a3	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.create	2026-09-29 15:11:05.516525+02
c9fd792e-b63e-453f-8354-fb20b16bc0f5	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.edit	2026-09-29 15:11:05.516525+02
db013a1a-5cea-45dc-941f-73e5583f88eb	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.delete	2026-09-29 15:11:05.516525+02
38a39334-016d-4e4a-ab09-7f4bcb6b9207	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.approve	2026-09-29 15:11:05.516525+02
ea2355f4-eb11-4f4f-a2b0-3553bf4a3e4a	d753901c-ec63-4a77-8e30-338ef83b5127	pending-dispatch.print	2026-09-29 15:11:05.516525+02
bae0c265-a55d-4f07-b66f-ac19b9f05832	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.read	2026-09-29 15:11:05.516525+02
8c9cc2f8-0331-4d9a-8869-3ad7762f1737	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.create	2026-09-29 15:11:05.516525+02
17aac7c3-ade6-467a-bb03-94b5c224a496	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.edit	2026-09-29 15:11:05.516525+02
f125a8ac-c484-4607-b4ad-d3694e8f4e4f	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.delete	2026-09-29 15:11:05.516525+02
939c892a-1701-4b8a-bb6f-b68e70e01c6a	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.approve	2026-09-29 15:11:05.516525+02
3daf0990-af2f-4bd2-a339-6326e636cb4d	d753901c-ec63-4a77-8e30-338ef83b5127	profit-loss.print	2026-09-29 15:11:05.516525+02
8b10cadd-d2ad-41e2-ba6c-4d44b48c634f	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.read	2026-09-29 15:11:05.516525+02
e55ca0d0-855c-49c7-b737-0e193e7fc393	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.create	2026-09-29 15:11:05.516525+02
be4395b4-41ab-4cd2-8521-77cdca4621fc	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.edit	2026-09-29 15:11:05.516525+02
ad9fd68c-a08a-4df4-8688-e494fe2e082a	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.delete	2026-09-29 15:11:05.516525+02
c0fde131-d7f4-482a-90dc-101fa471178c	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.approve	2026-09-29 15:11:05.516525+02
7e4b020d-05ed-4bfc-b179-2bfc194efbfa	d753901c-ec63-4a77-8e30-338ef83b5127	outstanding.print	2026-09-29 15:11:05.516525+02
3c68de58-910c-45bc-9c1f-acd18d18be5f	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.read	2026-09-30 06:50:09.730008+02
8b7cd6aa-f0ae-4c9a-83fa-811f3bce702b	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.create	2026-09-30 06:50:09.730008+02
a58169f6-66be-4233-be5b-1a1c278b6b08	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.edit	2026-09-30 06:50:09.730008+02
3d49d609-c9b2-4297-928f-88817e4c03f2	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.delete	2026-09-30 06:50:09.730008+02
d6d8b9d7-48ea-4016-9a73-f078e55f3df2	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.approve	2026-09-30 06:50:09.730008+02
77d55c35-1f5d-4aa7-a4ca-fe12a96f74db	beebb04f-5733-4626-a933-c8b15145a3fa	dashboard.print	2026-09-30 06:50:09.730008+02
a36158bd-de1c-476a-965e-86c28991e60c	beebb04f-5733-4626-a933-c8b15145a3fa	organization.read	2026-09-30 06:50:09.730008+02
ea42846e-3b9e-4f45-b561-dc80d2885631	beebb04f-5733-4626-a933-c8b15145a3fa	organization.create	2026-09-30 06:50:09.730008+02
4dde4e39-edf7-46b7-b162-0867dddc1dbc	beebb04f-5733-4626-a933-c8b15145a3fa	organization.edit	2026-09-30 06:50:09.730008+02
063da07f-3f4e-4a00-876d-4f3e96178617	beebb04f-5733-4626-a933-c8b15145a3fa	organization.delete	2026-09-30 06:50:09.730008+02
89d318ad-d563-4461-8e58-5395ecf056e4	beebb04f-5733-4626-a933-c8b15145a3fa	organization.approve	2026-09-30 06:50:09.730008+02
82070e3d-ee4f-456c-982e-35e4473d66f0	beebb04f-5733-4626-a933-c8b15145a3fa	organization.print	2026-09-30 06:50:09.730008+02
df004d78-6455-4ce9-81dd-f082189a8986	beebb04f-5733-4626-a933-c8b15145a3fa	item.read	2026-09-30 06:50:09.730008+02
ce112ba6-2425-4846-8a6d-c08167ad2fc2	beebb04f-5733-4626-a933-c8b15145a3fa	item.create	2026-09-30 06:50:09.730008+02
0667132f-7c6d-4ef9-b859-6c4d72de38b2	beebb04f-5733-4626-a933-c8b15145a3fa	item.edit	2026-09-30 06:50:09.730008+02
ec81edbb-e010-4172-a1ba-25eaf7bb8673	beebb04f-5733-4626-a933-c8b15145a3fa	item.delete	2026-09-30 06:50:09.730008+02
aa7c7d1e-183d-4c83-9310-a9c0a4e5a6fd	beebb04f-5733-4626-a933-c8b15145a3fa	item.approve	2026-09-30 06:50:09.730008+02
b112a434-3d0d-429e-a63a-d7e9e2c999f8	beebb04f-5733-4626-a933-c8b15145a3fa	item.print	2026-09-30 06:50:09.730008+02
41421988-a24e-4bd3-96c6-27a23a9bed01	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.read	2026-09-30 06:50:09.730008+02
94fd37e8-ec58-47b0-b658-46ce71a47d39	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.create	2026-09-30 06:50:09.730008+02
8286685a-de0a-4b5b-8962-0e24201baa04	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.edit	2026-09-30 06:50:09.730008+02
d70469fb-5032-4a94-8442-8fad94fdfe94	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.delete	2026-09-30 06:50:09.730008+02
83eb4127-fed6-44c5-ae63-ab52b91690df	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.approve	2026-09-30 06:50:09.730008+02
fb67f2b8-ab51-4eef-89d6-15f5895538b7	beebb04f-5733-4626-a933-c8b15145a3fa	gunnybag.print	2026-09-30 06:50:09.730008+02
18047bf3-155c-47b3-bf73-2c7318c1ba6a	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.read	2026-09-30 06:50:09.730008+02
2624b0e8-ebde-401c-8d55-b5c9d266eed6	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.create	2026-09-30 06:50:09.730008+02
0615a684-2525-4af0-87fc-34bed4f3e58c	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.edit	2026-09-30 06:50:09.730008+02
67524bc3-778b-4915-971f-9e386c5a3f3d	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.delete	2026-09-30 06:50:09.730008+02
b43b2c5f-0c0f-4602-a3dd-ad554fe9e873	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.approve	2026-09-30 06:50:09.730008+02
6ab3a9bc-36d5-4537-936e-e3c4a2b1a598	beebb04f-5733-4626-a933-c8b15145a3fa	supplier.print	2026-09-30 06:50:09.730008+02
48983997-48fd-4c88-8b17-8a0b8ed94762	beebb04f-5733-4626-a933-c8b15145a3fa	customer.read	2026-09-30 06:50:09.730008+02
4d7858e0-1e81-4503-b019-572dee46aca7	beebb04f-5733-4626-a933-c8b15145a3fa	customer.create	2026-09-30 06:50:09.730008+02
f48916da-bfb8-4544-985a-be4a5e387686	beebb04f-5733-4626-a933-c8b15145a3fa	customer.edit	2026-09-30 06:50:09.730008+02
cc054647-987b-477e-8878-6912529e6014	beebb04f-5733-4626-a933-c8b15145a3fa	customer.delete	2026-09-30 06:50:09.730008+02
2bd4e927-6d11-414b-bd44-24d7089de18c	beebb04f-5733-4626-a933-c8b15145a3fa	customer.approve	2026-09-30 06:50:09.730008+02
e8f4fdc1-544e-4af1-98b2-213ee1e40ab1	beebb04f-5733-4626-a933-c8b15145a3fa	customer.print	2026-09-30 06:50:09.730008+02
2855fdde-38e8-452c-b63b-d3f5557d5e52	beebb04f-5733-4626-a933-c8b15145a3fa	labour.read	2026-09-30 06:50:09.730008+02
a70cc85a-08ce-4f89-a951-7a68146ed84e	beebb04f-5733-4626-a933-c8b15145a3fa	labour.create	2026-09-30 06:50:09.730008+02
007ed0c6-8bb9-493c-be2e-bf9200cc5675	beebb04f-5733-4626-a933-c8b15145a3fa	labour.edit	2026-09-30 06:50:09.730008+02
a31ed263-979f-44c3-8edd-bad0ec429312	beebb04f-5733-4626-a933-c8b15145a3fa	labour.delete	2026-09-30 06:50:09.730008+02
1c4cabc1-fbfd-4371-ad21-446666c3c600	beebb04f-5733-4626-a933-c8b15145a3fa	labour.approve	2026-09-30 06:50:09.730008+02
214e8050-600a-43eb-b92c-134c0abe5b6d	beebb04f-5733-4626-a933-c8b15145a3fa	labour.print	2026-09-30 06:50:09.730008+02
a54a46a1-be5f-469b-ac8e-d0c36c28d30a	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.read	2026-09-30 06:50:09.730008+02
d97f663d-c851-44ab-b6fc-8372a9ab4811	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.create	2026-09-30 06:50:09.730008+02
1e54a681-5e15-4c15-aa36-c637f4311556	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.edit	2026-09-30 06:50:09.730008+02
9d257d3e-cae9-4119-9fe3-181440a68838	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.delete	2026-09-30 06:50:09.730008+02
5ff335b1-0a91-416c-a34c-977733b8cf25	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.approve	2026-09-30 06:50:09.730008+02
f200356b-e65a-4ce7-859d-c38074d96526	beebb04f-5733-4626-a933-c8b15145a3fa	bagpurchase.print	2026-09-30 06:50:09.730008+02
e0a803d4-9efc-4747-94d7-8a2a736e5751	beebb04f-5733-4626-a933-c8b15145a3fa	roles.read	2026-09-30 06:50:09.730008+02
383c7491-9e0b-408d-8ab6-fd8333919e63	beebb04f-5733-4626-a933-c8b15145a3fa	roles.create	2026-09-30 06:50:09.730008+02
ded9d07e-ac96-43bf-b7b5-20ace8bf814f	beebb04f-5733-4626-a933-c8b15145a3fa	roles.edit	2026-09-30 06:50:09.730008+02
a914fd26-f1c1-4b75-9698-069340238365	beebb04f-5733-4626-a933-c8b15145a3fa	roles.delete	2026-09-30 06:50:09.730008+02
fc7ae0f1-0173-45bd-911a-db3226488e0c	beebb04f-5733-4626-a933-c8b15145a3fa	roles.approve	2026-09-30 06:50:09.730008+02
5284499a-397a-46a5-ad06-65c499ff7234	beebb04f-5733-4626-a933-c8b15145a3fa	roles.print	2026-09-30 06:50:09.730008+02
46ad7d53-e1c5-4e0c-ab17-10f713240b5c	beebb04f-5733-4626-a933-c8b15145a3fa	users.read	2026-09-30 06:50:09.730008+02
b30ba76f-2427-4aa6-b34d-7240599590e4	beebb04f-5733-4626-a933-c8b15145a3fa	users.create	2026-09-30 06:50:09.730008+02
5be4ab8d-7274-4009-b829-9b8dd4e2c5d2	beebb04f-5733-4626-a933-c8b15145a3fa	users.edit	2026-09-30 06:50:09.730008+02
5a24aed3-ba38-48dd-a4ea-cb3df076cf2f	beebb04f-5733-4626-a933-c8b15145a3fa	users.delete	2026-09-30 06:50:09.730008+02
3b6e38ce-71f2-450a-9bbb-c9fe14b8add1	beebb04f-5733-4626-a933-c8b15145a3fa	users.approve	2026-09-30 06:50:09.730008+02
730a9d56-a72b-4c99-a596-4c5465358b8e	beebb04f-5733-4626-a933-c8b15145a3fa	users.print	2026-09-30 06:50:09.730008+02
b9c852e7-3931-4f4f-9a33-52c57d3d4109	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.read	2026-09-30 06:50:09.730008+02
6373908c-3a47-4e41-bb08-b440483a915b	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.create	2026-09-30 06:50:09.730008+02
fe2ff28e-2b84-4e76-b7f0-94f3bf62031c	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.edit	2026-09-30 06:50:09.730008+02
ffd34b64-131e-4835-9dd2-0d7983834056	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.delete	2026-09-30 06:50:09.730008+02
d4d2f7cb-7d74-4fa1-bc50-64a6d06092c8	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.approve	2026-09-30 06:50:09.730008+02
4e32add9-3112-4555-91ac-0699b1212abc	beebb04f-5733-4626-a933-c8b15145a3fa	user-permission.print	2026-09-30 06:50:09.730008+02
7883222e-b0a2-4fbe-9ee5-79e63c1bc479	beebb04f-5733-4626-a933-c8b15145a3fa	branches.read	2026-09-30 06:50:09.730008+02
9ce36c4e-cd14-4d0c-bd6e-405b77880737	beebb04f-5733-4626-a933-c8b15145a3fa	branches.create	2026-09-30 06:50:09.730008+02
8baee8f8-918e-48ee-8dee-cc2f85feca89	beebb04f-5733-4626-a933-c8b15145a3fa	branches.edit	2026-09-30 06:50:09.730008+02
5514904f-34cd-4910-97b9-c80d6ca3a784	beebb04f-5733-4626-a933-c8b15145a3fa	branches.delete	2026-09-30 06:50:09.730008+02
cdb019e7-c278-48b4-8408-cc03b7c8f3bb	beebb04f-5733-4626-a933-c8b15145a3fa	branches.approve	2026-09-30 06:50:09.730008+02
bad01d71-1c56-4464-a783-3650fb3ea4a1	beebb04f-5733-4626-a933-c8b15145a3fa	branches.print	2026-09-30 06:50:09.730008+02
182a3174-2644-4b91-a827-d7f295233479	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.read	2026-09-30 06:50:09.730008+02
85927d5d-3ddc-4ac0-9426-35841729490b	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.create	2026-09-30 06:50:09.730008+02
13189eb9-c963-409e-8664-f874d1c592f7	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.edit	2026-09-30 06:50:09.730008+02
49f5b7e4-a1dd-4bb5-b402-ffa34e049d8a	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.delete	2026-09-30 06:50:09.730008+02
d6cc3403-4c1d-48e7-b562-57e538293a9c	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.approve	2026-09-30 06:50:09.730008+02
3651a5b0-94db-47bf-80c2-ca2198ed80df	beebb04f-5733-4626-a933-c8b15145a3fa	branch-master.print	2026-09-30 06:50:09.730008+02
8aecf686-51ba-466d-ae93-aae824a07547	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.read	2026-09-30 06:50:09.730008+02
1722a203-3fff-473c-9b44-41ec30223234	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.create	2026-09-30 06:50:09.730008+02
fef86c7f-6e0e-4f0c-8d8a-5f3134f0c7fb	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.edit	2026-09-30 06:50:09.730008+02
be6deaff-de20-42d9-a58e-3c8c1ae8f4a5	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.delete	2026-09-30 06:50:09.730008+02
e24bed44-556e-420e-9f73-d437aaf791aa	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.approve	2026-09-30 06:50:09.730008+02
3c69bc5a-4d5b-43f4-be54-576e0bea63a7	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-order.print	2026-09-30 06:50:09.730008+02
c41cdd18-c531-49e0-96cd-453255f0283b	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.read	2026-09-30 06:50:09.730008+02
f9b94b42-e6e9-4098-a20c-44ab978e856b	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.create	2026-09-30 06:50:09.730008+02
f3b0959e-b9a7-4b71-8f6a-bbfb769d4419	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.edit	2026-09-30 06:50:09.730008+02
7cc1a719-2bb4-443c-afb6-0dbe2f688842	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.delete	2026-09-30 06:50:09.730008+02
ea0c9924-9f25-40b8-b353-d6ca4db281a7	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.approve	2026-09-30 06:50:09.730008+02
216a5593-af0f-4c6d-a098-de6edf5e5b70	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-invoice.print	2026-09-30 06:50:09.730008+02
a3896672-87d9-40f9-a794-767c4513c84f	beebb04f-5733-4626-a933-c8b15145a3fa	sales.read	2026-09-30 06:50:09.730008+02
c41a3e6e-9dc9-47d6-9ff0-894b77d5923f	beebb04f-5733-4626-a933-c8b15145a3fa	sales.create	2026-09-30 06:50:09.730008+02
d70877cb-0a60-483e-9941-aa4c08f37d6b	beebb04f-5733-4626-a933-c8b15145a3fa	sales.edit	2026-09-30 06:50:09.730008+02
d2adf969-cbdf-450e-8f8d-9efea27d44ec	beebb04f-5733-4626-a933-c8b15145a3fa	sales.delete	2026-09-30 06:50:09.730008+02
dc5ed4d6-d548-4cd6-aeac-f15e62d7f627	beebb04f-5733-4626-a933-c8b15145a3fa	sales.approve	2026-09-30 06:50:09.730008+02
17b8c8c9-6b69-4cbd-8b0a-386ba89430e6	beebb04f-5733-4626-a933-c8b15145a3fa	sales.print	2026-09-30 06:50:09.730008+02
a5979dd5-15e0-4ad1-8e49-86a697948588	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.read	2026-09-30 06:50:09.730008+02
d76eea27-d803-4f45-9e20-744c3c30c530	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.create	2026-09-30 06:50:09.730008+02
16caabfc-9532-4b47-a28f-4259d1714927	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.edit	2026-09-30 06:50:09.730008+02
a53777af-6662-4a8d-b332-1460aa306798	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.delete	2026-09-30 06:50:09.730008+02
13c5831f-7ce0-4711-971c-91bef83e8e35	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.approve	2026-09-30 06:50:09.730008+02
3996246f-7eae-4117-8332-0e1d139a0bbc	beebb04f-5733-4626-a933-c8b15145a3fa	loading-dispatch.print	2026-09-30 06:50:09.730008+02
189d9311-503b-4112-b5d2-44557ae9eae6	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.read	2026-09-30 06:50:09.730008+02
9268e531-a392-46c0-bcd7-904de7123349	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.create	2026-09-30 06:50:09.730008+02
bdc8c4d3-19b3-4f18-be25-3acc4cfeebb4	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.edit	2026-09-30 06:50:09.730008+02
487051c1-70fd-4e1c-975a-5c8ae2e07cb8	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.delete	2026-09-30 06:50:09.730008+02
a4797f06-0eff-40de-ad16-b460fd28c5ba	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.approve	2026-09-30 06:50:09.730008+02
21f2ec26-44c0-48fc-952f-1af98322441b	beebb04f-5733-4626-a933-c8b15145a3fa	customer-receipt.print	2026-09-30 06:50:09.730008+02
f6f533fe-1aac-4e67-a24b-542f585a795e	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.read	2026-09-30 06:50:09.730008+02
24d269e4-5848-4240-9ff2-c54ffb9cdc37	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.create	2026-09-30 06:50:09.730008+02
f9d59899-c92b-4fcb-a04e-bcdb339467a3	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.edit	2026-09-30 06:50:09.730008+02
85d62024-32d4-4d0c-a2bd-6ddceae296bf	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.delete	2026-09-30 06:50:09.730008+02
800fa01f-5873-4110-b860-5917de965713	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.approve	2026-09-30 06:50:09.730008+02
15ce49a0-0285-4e1c-980d-815e5f63f500	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-payment.print	2026-09-30 06:50:09.730008+02
8e589074-e187-4225-aaf5-853299269ce4	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.read	2026-09-30 06:50:09.730008+02
36dffc7a-0994-4b0a-8df2-f3c594a8532c	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.create	2026-09-30 06:50:09.730008+02
1e4fcc2f-b1f4-4ae6-b1b6-484a2c3dbe24	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.edit	2026-09-30 06:50:09.730008+02
abe6a039-5133-4811-aa28-1f80fc163c5d	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.delete	2026-09-30 06:50:09.730008+02
786f0717-91ba-455b-8a7e-8b197dc3bb3c	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.approve	2026-09-30 06:50:09.730008+02
ba223c82-2514-4740-80b5-d79e124f44d3	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance.print	2026-09-30 06:50:09.730008+02
85ad9f00-8e19-41da-bde6-eff4841ee7d4	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.read	2026-09-30 06:50:09.730008+02
e7960270-3ac4-4ae2-a207-f83e9eab70d9	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.create	2026-09-30 06:50:09.730008+02
4b2b4146-6818-4710-9dbb-df0fc802e6cc	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.edit	2026-09-30 06:50:09.730008+02
4c4b2b74-ac76-44f4-8295-867ff431fbf9	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.delete	2026-09-30 06:50:09.730008+02
51fae6d6-8a11-4e91-8ffd-e4afb331df38	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.approve	2026-09-30 06:50:09.730008+02
7c4c38ee-975d-49de-baa3-47d2cc640cd2	beebb04f-5733-4626-a933-c8b15145a3fa	cash-bank-expense.print	2026-09-30 06:50:09.730008+02
e3c26f56-ac63-4775-b2a5-2000ec8b3d7e	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.read	2026-09-30 06:50:09.730008+02
6ff09a66-d513-4a83-8075-119bc2471636	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.create	2026-09-30 06:50:09.730008+02
d4a95fbc-5c96-4ce1-838e-2f64af1cce0c	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.edit	2026-09-30 06:50:09.730008+02
09478d6e-f67b-4c93-8cec-c3a798a194ae	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.delete	2026-09-30 06:50:09.730008+02
77c3789c-ae1e-4eb8-bb5d-7c94aede6b54	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.approve	2026-09-30 06:50:09.730008+02
0f65fcce-d892-4db9-84a7-7821f8f45a55	beebb04f-5733-4626-a933-c8b15145a3fa	purchase-register.print	2026-09-30 06:50:09.730008+02
f6db8724-315e-4284-a94c-0a1e7e7865f1	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.read	2026-09-30 06:50:09.730008+02
6af3c26a-95c4-490c-b87d-20537f71f976	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.create	2026-09-30 06:50:09.730008+02
14d96efe-02dc-49f2-9119-096d3fdd389a	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.edit	2026-09-30 06:50:09.730008+02
a31aebfe-1264-4511-a7b2-91cbe3142b5d	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.delete	2026-09-30 06:50:09.730008+02
68ed8f75-4372-4c9f-ac8e-01e988fc0f39	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.approve	2026-09-30 06:50:09.730008+02
d182e31d-e20f-49a2-acaf-d9eb97efd121	beebb04f-5733-4626-a933-c8b15145a3fa	sales-register.print	2026-09-30 06:50:09.730008+02
7311e4c5-48e9-4c2a-994e-68cf00d87cf5	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.read	2026-09-30 06:50:09.730008+02
eb553dc6-ac83-4ce8-81db-b2fa149e09e4	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.create	2026-09-30 06:50:09.730008+02
177de3f1-a28b-4628-a35c-8299fcc2127c	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.edit	2026-09-30 06:50:09.730008+02
38dc7ad7-3809-494e-918a-e708f2c6da5f	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.delete	2026-09-30 06:50:09.730008+02
c24b2259-0f91-4303-a727-dfbb42cc12fe	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.approve	2026-09-30 06:50:09.730008+02
ea1af69f-9cb9-4a16-947f-c568ae5b17fa	beebb04f-5733-4626-a933-c8b15145a3fa	supplier-statement.print	2026-09-30 06:50:09.730008+02
fda63aef-1c92-42fa-9ee3-b6ad70d760c1	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.read	2026-09-30 06:50:09.730008+02
04c6c937-711e-489f-8897-4029a1fbbdc7	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.create	2026-09-30 06:50:09.730008+02
425aead2-bc46-43c4-90fb-d023af5e6cfc	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.edit	2026-09-30 06:50:09.730008+02
934d7510-de0a-425e-9716-1cc27c48d936	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.delete	2026-09-30 06:50:09.730008+02
ffb660ee-c417-4021-a7e2-1f0441d0f607	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.approve	2026-09-30 06:50:09.730008+02
bfb08063-2767-4fa3-a6b2-1dcf8f34d281	beebb04f-5733-4626-a933-c8b15145a3fa	customer-statement.print	2026-09-30 06:50:09.730008+02
ee104bb7-c811-46a6-9485-298d6e015970	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.read	2026-09-30 06:50:09.730008+02
ad9a940b-2a1f-4cf4-8caa-9c7b119fb480	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.create	2026-09-30 06:50:09.730008+02
e88ab546-aa94-41f0-8044-3051cb8bd1ef	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.edit	2026-09-30 06:50:09.730008+02
74ac7da3-c3f8-445a-89df-e49cf96f261b	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.delete	2026-09-30 06:50:09.730008+02
7cfc6a21-4704-4546-8e22-921188afb6e2	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.approve	2026-09-30 06:50:09.730008+02
5d3b4109-1d2d-4834-a872-6903df3248d4	beebb04f-5733-4626-a933-c8b15145a3fa	labour-attendance-report.print	2026-09-30 06:50:09.730008+02
f2270f95-6a4f-40fb-9900-5039c21d75eb	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.read	2026-09-30 06:50:09.730008+02
ff8e81b7-d0c1-4467-96cb-80fdd89413a5	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.create	2026-09-30 06:50:09.730008+02
b2ef6c04-9a2a-4a1e-9a5b-24e1fc89b717	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.edit	2026-09-30 06:50:09.730008+02
2c7a6df9-d537-414e-83ad-09a37b90fecd	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.delete	2026-09-30 06:50:09.730008+02
ecdf71b6-6493-4598-8127-585e5e2a1748	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.approve	2026-09-30 06:50:09.730008+02
21a2ea2f-d3dd-4e29-a159-1f5e3286ad8f	beebb04f-5733-4626-a933-c8b15145a3fa	pending-dispatch.print	2026-09-30 06:50:09.730008+02
7fbfd7e4-3a23-4b9f-9e27-dfd7f36a286b	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.read	2026-09-30 06:50:09.730008+02
4223118e-89d8-4261-9330-1c7618098625	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.create	2026-09-30 06:50:09.730008+02
9ab22c47-ec32-4b97-b310-f759ac948f69	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.edit	2026-09-30 06:50:09.730008+02
a75e5c71-2cb5-4be1-abc3-9e35912f6877	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.delete	2026-09-30 06:50:09.730008+02
4284f57b-4676-4426-8a14-93dbf24074bc	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.approve	2026-09-30 06:50:09.730008+02
0ef9935e-34d2-48af-ba10-84282a7505fd	beebb04f-5733-4626-a933-c8b15145a3fa	profit-loss.print	2026-09-30 06:50:09.730008+02
64e0f460-9c3c-4585-9c48-d3374ce83fc5	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.read	2026-09-30 06:50:09.730008+02
b8031a79-e4c1-48a1-a321-a0160fb7d465	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.create	2026-09-30 06:50:09.730008+02
c20398e3-6d8b-4fb4-8229-eb818249e305	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.edit	2026-09-30 06:50:09.730008+02
e78d06ce-4d69-476c-93d4-b1570f66b5bf	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.delete	2026-09-30 06:50:09.730008+02
788e277f-751a-4dec-9ab6-b27a925ba1eb	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.approve	2026-09-30 06:50:09.730008+02
1f24cbdc-92fa-45bd-81b2-20bd2d4cccca	beebb04f-5733-4626-a933-c8b15145a3fa	outstanding.print	2026-09-30 06:50:09.730008+02
01e94fa5-8274-41f3-bb72-68aa179f69ff	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.read	2026-09-30 06:56:04.591103+02
7bfb1bd4-64a4-4ccd-926d-4ccb2c4a1185	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.create	2026-09-30 06:56:04.591103+02
0f3bb9cc-8eda-41e2-812f-840145c97a64	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.edit	2026-09-30 06:56:04.591103+02
c9e5ab20-4cbd-4bcf-93d3-6a3984639ab2	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.delete	2026-09-30 06:56:04.591103+02
f7a87ff3-c419-4cde-ba31-92e1dc274339	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.approve	2026-09-30 06:56:04.591103+02
6e5e8a83-f8e9-498b-a41d-5f7c202715a6	3c948ec5-ff18-42a7-8d94-41b896b718d4	dashboard.print	2026-09-30 06:56:04.591103+02
3ecb6628-9d98-46af-982a-81935a256a21	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.read	2026-09-30 06:56:04.591103+02
77369026-f1a0-4c4a-8339-0a9939b94d0d	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.create	2026-09-30 06:56:04.591103+02
e4e24168-fa76-497b-823c-f4e1fb6714a7	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.edit	2026-09-30 06:56:04.591103+02
8ae637fe-dda3-4547-bcaa-c7755b03ffdb	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.delete	2026-09-30 06:56:04.591103+02
5d7d42de-9d23-44de-be74-cf8d7ed5733b	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.approve	2026-09-30 06:56:04.591103+02
9cbd5151-e843-4cc1-849d-090c14d58dc5	3c948ec5-ff18-42a7-8d94-41b896b718d4	organization.print	2026-09-30 06:56:04.591103+02
69903d3e-16a3-49a5-8c4c-043e4c9fa959	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.read	2026-09-30 06:56:04.591103+02
6b814ae1-2999-4416-ac6e-566d40a5d2ea	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.create	2026-09-30 06:56:04.591103+02
1dc4838f-9d12-458d-af57-09a76b8a9191	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.edit	2026-09-30 06:56:04.591103+02
f7eee71d-b558-40f2-8ac6-becebce0d9aa	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.delete	2026-09-30 06:56:04.591103+02
bbe67bdd-e873-4e30-85d0-35e2a44b24fd	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.approve	2026-09-30 06:56:04.591103+02
94d39358-82ed-4978-ad37-6a15ac3c1c58	3c948ec5-ff18-42a7-8d94-41b896b718d4	item.print	2026-09-30 06:56:04.591103+02
d6ff38f1-481a-43d6-824c-8664f18e5928	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.read	2026-09-30 06:56:04.591103+02
1c8a3cc0-23a3-4e82-9df3-3eeece68a65c	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.create	2026-09-30 06:56:04.591103+02
400699d2-0889-4c56-879f-a140949e4ebd	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.edit	2026-09-30 06:56:04.591103+02
41f2cf70-21f3-4e6a-b1b5-d655bb9948d6	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.delete	2026-09-30 06:56:04.591103+02
d9a3dd5e-6975-4481-bf9d-a9923df307d7	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.approve	2026-09-30 06:56:04.591103+02
5372c8f8-bc9f-4b69-b03a-521c96a730e7	3c948ec5-ff18-42a7-8d94-41b896b718d4	gunnybag.print	2026-09-30 06:56:04.591103+02
0776e99c-5fa8-473f-825e-5f3a3d2a05d3	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.read	2026-09-30 06:56:04.591103+02
eb2365af-a8a7-4086-91a2-695674d7a089	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.create	2026-09-30 06:56:04.591103+02
267ae18f-c4ba-4caf-8098-ab9803137e10	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.edit	2026-09-30 06:56:04.591103+02
aadf9854-c64c-413a-b8f1-cf6cf491a208	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.delete	2026-09-30 06:56:04.591103+02
4aba75cb-04dc-4a4c-8eea-9d353ce0281a	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.approve	2026-09-30 06:56:04.591103+02
44431ee9-e37d-472d-9d6d-071c46a21eba	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier.print	2026-09-30 06:56:04.591103+02
9d882add-686a-4e11-ac50-8f57511ad438	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.read	2026-09-30 06:56:04.591103+02
392591f2-02a7-4c87-bbf6-91863b893f44	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.create	2026-09-30 06:56:04.591103+02
5af75aa0-a4e5-46f6-b886-51449997f50f	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.edit	2026-09-30 06:56:04.591103+02
ca502731-64f5-40c9-acbb-730796f69f7b	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.delete	2026-09-30 06:56:04.591103+02
16dc26f6-776d-429c-9301-ca1e52d6e6b2	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.approve	2026-09-30 06:56:04.591103+02
a43ee893-0c76-4a71-be34-d4cf833d9eae	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer.print	2026-09-30 06:56:04.591103+02
a02c3757-2e32-45df-b144-c1596b290d4c	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.read	2026-09-30 06:56:04.591103+02
9396baf4-047f-49ec-8067-d0a6320fd69e	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.create	2026-09-30 06:56:04.591103+02
6a2f143a-2c4d-4e92-93f9-26d07303aad3	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.edit	2026-09-30 06:56:04.591103+02
dd2abb62-6cc8-4879-99f6-6306a4b4041f	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.delete	2026-09-30 06:56:04.591103+02
6a4b6116-54a6-4d10-97a4-7d5a0bef8cf3	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.approve	2026-09-30 06:56:04.591103+02
988d1071-04f6-4094-ba58-6499070e7e6b	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour.print	2026-09-30 06:56:04.591103+02
eeec9c3a-e51b-4476-b7ae-cd1384000ce2	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.read	2026-09-30 06:56:04.591103+02
503fdea3-65ea-4b49-b7f8-a1b56e7736dc	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.create	2026-09-30 06:56:04.591103+02
1f09fd40-500f-4ae5-aa3a-da7ff85ef03e	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.edit	2026-09-30 06:56:04.591103+02
6e974f4d-a022-4a50-b4fc-425858485393	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.delete	2026-09-30 06:56:04.591103+02
7078c6f2-ac91-4d91-afc9-516468aed925	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.approve	2026-09-30 06:56:04.591103+02
de9e1f1b-a873-44d1-be69-6a04a3b5b8e1	3c948ec5-ff18-42a7-8d94-41b896b718d4	bagpurchase.print	2026-09-30 06:56:04.591103+02
5eabe1f7-153a-457e-baef-001593a75690	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.read	2026-09-30 06:56:04.591103+02
6325fd1f-7112-4bc8-a6bd-a6289c8f4fa0	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.create	2026-09-30 06:56:04.591103+02
9ec610b1-3058-4794-913c-cc430cb98507	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.edit	2026-09-30 06:56:04.591103+02
ee8c53fb-efae-4d0c-a16a-f16bf899d31d	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.delete	2026-09-30 06:56:04.591103+02
f2555cf0-968d-47e2-bc0a-579c6d4ccbe6	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.approve	2026-09-30 06:56:04.591103+02
39ddec2d-c77a-4ba8-b7ff-8979b05b611d	3c948ec5-ff18-42a7-8d94-41b896b718d4	roles.print	2026-09-30 06:56:04.591103+02
f522c902-a6c3-47ae-9c9c-c2798441a9c9	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.read	2026-09-30 06:56:04.591103+02
e8a38f9c-2253-4b17-92ff-cd1c7c60d788	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.create	2026-09-30 06:56:04.591103+02
4ea54264-595c-497a-ad4d-138585b44053	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.edit	2026-09-30 06:56:04.591103+02
67a7a0b0-9564-4723-91c7-b72773ee567d	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.delete	2026-09-30 06:56:04.591103+02
59af43cf-afa8-45ff-8ddd-79a1daccfc1b	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.approve	2026-09-30 06:56:04.591103+02
5db8b166-2119-4d26-85fe-a759fdb7bb2e	3c948ec5-ff18-42a7-8d94-41b896b718d4	users.print	2026-09-30 06:56:04.591103+02
0cca660b-859e-4e05-800a-d29bd2176f8e	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.read	2026-09-30 06:56:04.591103+02
32feaae7-ece8-4ef9-bc74-8fb5eb36ba97	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.create	2026-09-30 06:56:04.591103+02
01469ef9-d916-4457-b261-8d123fdbeffe	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.edit	2026-09-30 06:56:04.591103+02
0c6e8049-463f-4872-b99b-a4ef2477bdc0	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.delete	2026-09-30 06:56:04.591103+02
e6edb820-66bc-4189-b5a7-a187e19bbf40	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.approve	2026-09-30 06:56:04.591103+02
6272e8e8-eba6-47b3-bf67-78b3c2eb6108	3c948ec5-ff18-42a7-8d94-41b896b718d4	user-permission.print	2026-09-30 06:56:04.591103+02
2a76ca5f-91c0-4db6-986b-d3d5abf695ad	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.read	2026-09-30 06:56:04.591103+02
939d5fe0-1d95-47e7-ba60-4b95fe1ebe65	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.create	2026-09-30 06:56:04.591103+02
e29db14c-fcd3-48b4-93e9-f4725eb34ec5	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.edit	2026-09-30 06:56:04.591103+02
f4ca3061-3bda-478f-b406-a617e586d0c1	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.delete	2026-09-30 06:56:04.591103+02
93bc578f-c2de-4376-a31b-e49ec303b988	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.approve	2026-09-30 06:56:04.591103+02
9a153113-d0e1-4274-a896-41e1d0e90ea7	3c948ec5-ff18-42a7-8d94-41b896b718d4	branches.print	2026-09-30 06:56:04.591103+02
a11ab85b-004b-4c38-ac30-7494dfe7da5b	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.read	2026-09-30 06:56:04.591103+02
b30d72e5-a030-440f-bf9e-23e0a3082772	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.create	2026-09-30 06:56:04.591103+02
df7424fa-0b76-4f7e-a9f3-191b9052842b	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.edit	2026-09-30 06:56:04.591103+02
d6d8cc3e-31cc-4892-b12c-d86d319d80b9	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.delete	2026-09-30 06:56:04.591103+02
30b64b02-c8f5-4850-9de3-296000e683d4	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.approve	2026-09-30 06:56:04.591103+02
40264b37-5304-41b6-8cfe-f488a5365a95	3c948ec5-ff18-42a7-8d94-41b896b718d4	branch-master.print	2026-09-30 06:56:04.591103+02
65c8e591-50ee-4416-931a-6ae8eb8385f9	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.read	2026-09-30 06:56:04.591103+02
2e7692f9-82d8-478b-a935-1999495c3ca3	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.create	2026-09-30 06:56:04.591103+02
cc3f7214-62a0-4bff-9b25-46321d3c3c3c	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.edit	2026-09-30 06:56:04.591103+02
6dfbb391-4e76-4a1a-8f98-08bb7cd21051	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.delete	2026-09-30 06:56:04.591103+02
2341b1b8-326d-4c96-a315-0a3f53095848	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.approve	2026-09-30 06:56:04.591103+02
2db4d4dc-0859-4042-9400-622ab0c492db	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-order.print	2026-09-30 06:56:04.591103+02
4f3dd371-b046-48b0-a8dc-2307af538e7b	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.read	2026-09-30 06:56:04.591103+02
882e8684-1b31-47ae-9f5e-9eb2eb305f22	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.create	2026-09-30 06:56:04.591103+02
85bc4bcf-3e52-4816-969d-1db1dbd4d15c	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.edit	2026-09-30 06:56:04.591103+02
98edab14-2401-4b14-89ef-886dffb29f1f	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.delete	2026-09-30 06:56:04.591103+02
5cc266dc-8942-43b3-aa49-e4968c8819bb	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.approve	2026-09-30 06:56:04.591103+02
2a2035b4-af3b-4531-a2a1-e6f3a36898ca	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-invoice.print	2026-09-30 06:56:04.591103+02
897d06ce-aa76-471f-92d8-2a467c565fc8	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.read	2026-09-30 06:56:04.591103+02
6eb9ea7f-2ff7-4766-8fc4-3c9e4df4bd0f	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.create	2026-09-30 06:56:04.591103+02
bb03819e-4bfa-4b79-b4b5-3c543bc32f79	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.edit	2026-09-30 06:56:04.591103+02
cc1499d6-0f16-43b3-935a-6cdb8ea361bd	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.delete	2026-09-30 06:56:04.591103+02
f2f89ca9-0348-429a-80a5-a88de4a45920	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.approve	2026-09-30 06:56:04.591103+02
4f98eed2-1d17-4c1e-b505-104918756a28	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales.print	2026-09-30 06:56:04.591103+02
d6a93039-8e6b-4e8d-8b35-ff79469d1ed6	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.read	2026-09-30 06:56:04.591103+02
3afa348c-664b-470b-affe-57118ba6724f	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.create	2026-09-30 06:56:04.591103+02
86400d8b-0a69-40b1-b16c-f47e885d22a6	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.edit	2026-09-30 06:56:04.591103+02
b00e2971-abd1-4c59-9324-335116fea16a	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.delete	2026-09-30 06:56:04.591103+02
c2ffe910-cea2-4555-bc61-947b6748ad31	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.approve	2026-09-30 06:56:04.591103+02
968f9ebe-34a2-4457-8691-923c781dbe10	3c948ec5-ff18-42a7-8d94-41b896b718d4	loading-dispatch.print	2026-09-30 06:56:04.591103+02
a99ea05c-5eb7-47f1-9f4d-7d7ea2aaae3a	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.read	2026-09-30 06:56:04.591103+02
6027ff92-3e3c-4da8-9f51-5634ab0493a1	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.create	2026-09-30 06:56:04.591103+02
0ba34eaa-a8a4-4449-81cf-838c907616d7	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.edit	2026-09-30 06:56:04.591103+02
ac41a7fa-79e3-4476-869c-a99b197132c9	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.delete	2026-09-30 06:56:04.591103+02
58921dad-0b66-4db3-8555-e05a3e1bf2e9	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.approve	2026-09-30 06:56:04.591103+02
a0dcca12-fcfa-412d-848a-b709a9218a78	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-receipt.print	2026-09-30 06:56:04.591103+02
4a53963f-bfe3-4a89-a022-1a3754c86bcf	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.read	2026-09-30 06:56:04.591103+02
13717b5e-2687-46c6-aeae-47989f6faf15	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.create	2026-09-30 06:56:04.591103+02
458460b6-593a-41da-937d-2287335a20eb	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.edit	2026-09-30 06:56:04.591103+02
c1e34fb5-401f-4f7d-b7f5-fc61e1a928fe	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.delete	2026-09-30 06:56:04.591103+02
d7ef8954-7a17-4cd1-939c-151bf2d2b30c	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.approve	2026-09-30 06:56:04.591103+02
cbaf88df-ee2f-4ab5-8fbc-d130ba92f70f	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-payment.print	2026-09-30 06:56:04.591103+02
e26ee2f3-3fba-45c9-82c8-f52084586222	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.read	2026-09-30 06:56:04.591103+02
fe8ee283-8074-47da-bdce-01f9cd8616d4	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.create	2026-09-30 06:56:04.591103+02
aea21d3b-a4df-4896-9992-2f823d223504	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.edit	2026-09-30 06:56:04.591103+02
c70fce8b-adda-4932-bfe8-74c7a487bf27	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.delete	2026-09-30 06:56:04.591103+02
974cadcf-fedb-47fc-bfd0-9b08c625813c	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.approve	2026-09-30 06:56:04.591103+02
f940a8c0-602a-4ebf-b2b6-19a8e44804ee	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance.print	2026-09-30 06:56:04.591103+02
61cfe4f6-5103-4c95-a7cd-d579b6a1e14a	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.read	2026-09-30 06:56:04.591103+02
84e202fc-0f25-4de4-b12c-8e121c6ff366	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.create	2026-09-30 06:56:04.591103+02
e0ff4960-60c7-4408-9c28-77973703ce87	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.edit	2026-09-30 06:56:04.591103+02
07fd1b6f-166e-42e5-bdf0-47af2f59b79b	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.delete	2026-09-30 06:56:04.591103+02
1f372710-9e96-4b26-8fe0-dc50920d30c9	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.approve	2026-09-30 06:56:04.591103+02
042e27d9-6841-4bd5-921b-842ffdbb2952	3c948ec5-ff18-42a7-8d94-41b896b718d4	cash-bank-expense.print	2026-09-30 06:56:04.591103+02
d0197a49-8ad5-4228-b8ae-93e4526e2bb7	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.read	2026-09-30 06:56:04.591103+02
f1d1ac68-3435-49cf-9efc-237323b20f89	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.create	2026-09-30 06:56:04.591103+02
eb867d2a-fc44-40d6-b8aa-1754dec792a9	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.edit	2026-09-30 06:56:04.591103+02
4a0081e9-7c8c-490f-b15a-61e709559220	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.delete	2026-09-30 06:56:04.591103+02
0e64ca26-ba98-4b56-bbbe-371104de3e1e	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.approve	2026-09-30 06:56:04.591103+02
907b9d28-5a0a-4d40-a52f-7761ae179983	3c948ec5-ff18-42a7-8d94-41b896b718d4	purchase-register.print	2026-09-30 06:56:04.591103+02
70ce9111-c19a-40a7-9d55-9a4e4f083ffa	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.read	2026-09-30 06:56:04.591103+02
036a72d6-bd59-44c9-8b20-18efe9f450f9	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.create	2026-09-30 06:56:04.591103+02
e1d8888a-f704-4277-b354-a4478c59ba57	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.edit	2026-09-30 06:56:04.591103+02
e2cd17bd-37e1-428d-a487-0a70359d20d6	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.delete	2026-09-30 06:56:04.591103+02
71d27854-8022-4c40-bd7c-2cab3a408a36	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.approve	2026-09-30 06:56:04.591103+02
39a309e1-a0c2-4187-8f00-80d9dd474393	3c948ec5-ff18-42a7-8d94-41b896b718d4	sales-register.print	2026-09-30 06:56:04.591103+02
f925e71b-097a-4074-84f6-23853e9c9c87	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.read	2026-09-30 06:56:04.591103+02
a815d3b9-1835-470e-b5ea-d354bab51ee0	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.create	2026-09-30 06:56:04.591103+02
b7079483-18a8-4504-b1da-70feb2e603dd	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.edit	2026-09-30 06:56:04.591103+02
1303738b-b38d-436d-a9f0-0fdbc35e6986	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.delete	2026-09-30 06:56:04.591103+02
1d38b647-39cf-43b7-8fed-fb588e54533c	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.approve	2026-09-30 06:56:04.591103+02
5b3b393e-a0cd-4ac2-a487-7c02c9a1be19	3c948ec5-ff18-42a7-8d94-41b896b718d4	supplier-statement.print	2026-09-30 06:56:04.591103+02
d75cc832-cecb-43f7-8385-06f8d2ab5b2a	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.read	2026-09-30 06:56:04.591103+02
4bbe6680-7e06-40f1-9c8e-4284533cc960	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.create	2026-09-30 06:56:04.591103+02
4963109f-c77f-4836-9b02-f7a769a0bbc4	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.edit	2026-09-30 06:56:04.591103+02
8fad706d-2153-4079-a8dd-8a9d01c125b9	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.delete	2026-09-30 06:56:04.591103+02
e8763295-1e1e-476f-86da-e5256621f2b7	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.approve	2026-09-30 06:56:04.591103+02
ef0ef8cf-92bf-43ef-bec2-72067ee54725	3c948ec5-ff18-42a7-8d94-41b896b718d4	customer-statement.print	2026-09-30 06:56:04.591103+02
f1459322-9af0-4893-9b2f-40172da04b55	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.read	2026-09-30 06:56:04.591103+02
5ff86b11-4aa9-4656-b897-2333ab8b1ee1	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.create	2026-09-30 06:56:04.591103+02
6fd0e743-6ff4-4ae7-97b2-899054437dc2	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.edit	2026-09-30 06:56:04.591103+02
3b2f3d0c-5dea-4bdf-b328-38ccd1fc8bf8	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.delete	2026-09-30 06:56:04.591103+02
eae300dc-73a6-44a0-a2ef-5d61b758c61d	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.approve	2026-09-30 06:56:04.591103+02
d124d066-55cc-422e-8ded-b5815edff7e9	3c948ec5-ff18-42a7-8d94-41b896b718d4	labour-attendance-report.print	2026-09-30 06:56:04.591103+02
cd0cba44-7271-441c-961c-20878e3a2009	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.read	2026-09-30 06:56:04.591103+02
f97bb69a-b00d-4ef7-a475-b43100f05e8b	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.create	2026-09-30 06:56:04.591103+02
e725192f-3f47-4828-b90d-836737144f89	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.edit	2026-09-30 06:56:04.591103+02
40c5f743-ad05-4551-bae4-19582c019150	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.delete	2026-09-30 06:56:04.591103+02
a83d1cc7-b9c7-45ef-8bf5-a11fb21b5b48	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.approve	2026-09-30 06:56:04.591103+02
2c6ce162-2615-4bce-a1de-7cb58ff377f3	3c948ec5-ff18-42a7-8d94-41b896b718d4	pending-dispatch.print	2026-09-30 06:56:04.591103+02
8b3b955b-0b72-4151-9828-aca9304c934e	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.read	2026-09-30 06:56:04.591103+02
e8e2bac4-c5d8-4abd-8072-33692e07696b	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.create	2026-09-30 06:56:04.591103+02
4653d656-4fc4-41a7-b418-2b53d4dc2344	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.edit	2026-09-30 06:56:04.591103+02
d1362b66-aa76-4d1d-b6ee-810cbda043e0	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.delete	2026-09-30 06:56:04.591103+02
96b4d331-0451-468a-a27c-3c34055617c1	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.approve	2026-09-30 06:56:04.591103+02
ac87d7ab-2019-4664-b60a-7c8e570c2409	3c948ec5-ff18-42a7-8d94-41b896b718d4	profit-loss.print	2026-09-30 06:56:04.591103+02
645754d8-6cd1-490d-b3e7-71e3ecdc924a	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.read	2026-09-30 06:56:04.591103+02
4ddb9a09-ba2b-4346-b5e2-315950cf546e	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.create	2026-09-30 06:56:04.591103+02
4ef05a09-9dcf-4083-9535-c2a5431ac4fd	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.edit	2026-09-30 06:56:04.591103+02
680f0fcb-cfd3-499f-9e42-ad0be98cb38d	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.delete	2026-09-30 06:56:04.591103+02
6f8f7514-f2fd-48d9-9f89-c7fa7c2d27d0	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.approve	2026-09-30 06:56:04.591103+02
55ce4db3-8cd6-4694-b26f-753733d0da32	3c948ec5-ff18-42a7-8d94-41b896b718d4	outstanding.print	2026-09-30 06:56:04.591103+02
23171e1d-2609-4972-a9b3-a7dddba752c3	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.read	2026-09-30 11:03:02.608629+02
220e5f2b-0a6a-4225-ba1a-89b7174fcc17	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.create	2026-09-30 11:03:02.608629+02
d30cee8c-0974-4de5-8f3b-63fe3dce66f2	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.edit	2026-09-30 11:03:02.608629+02
d0a3a31a-3752-4d93-beda-d806d23776ad	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.delete	2026-09-30 11:03:02.608629+02
837d510f-e22a-47f6-8e93-a6a0c6a9bad9	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.approve	2026-09-30 11:03:02.608629+02
302ee252-ba4b-462d-9a48-705fc95c98cf	cc92d7e1-3f76-439d-b726-85a96790b7cb	dashboard.print	2026-09-30 11:03:02.608629+02
37473e94-0daf-45b4-b609-d6c62b658482	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.read	2026-09-30 11:03:02.608629+02
b75b7373-6ad3-4de6-8672-07db46dc0990	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.create	2026-09-30 11:03:02.608629+02
85c85628-0bdf-4f9c-80e9-5edc65ae8b52	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.edit	2026-09-30 11:03:02.608629+02
cf6eaded-5725-4364-b853-880705d59d98	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.delete	2026-09-30 11:03:02.608629+02
3295e22f-1b08-4718-9c6d-e630550fbc8c	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.approve	2026-09-30 11:03:02.608629+02
0242f1a9-c12f-460b-903c-38533b92e4e3	cc92d7e1-3f76-439d-b726-85a96790b7cb	organization.print	2026-09-30 11:03:02.608629+02
029fdf55-3fd4-4e61-a056-8bcbc5d179b8	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.read	2026-09-30 11:03:02.608629+02
0d51f68d-fd6a-461b-ac47-5d95d77ca9bf	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.create	2026-09-30 11:03:02.608629+02
df95b9f2-4d64-44a7-9d7d-6c3624b78c26	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.edit	2026-09-30 11:03:02.608629+02
d6eaa8df-52cb-4396-939b-67553e006df9	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.delete	2026-09-30 11:03:02.608629+02
f3cefff0-9202-4d2f-8e71-6c2f6ac50dee	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.approve	2026-09-30 11:03:02.608629+02
ec728fdb-a003-49df-9a9b-4be8254641f7	cc92d7e1-3f76-439d-b726-85a96790b7cb	item.print	2026-09-30 11:03:02.608629+02
188d2917-42d1-4c29-b062-3b8f73076653	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.read	2026-09-30 11:03:02.608629+02
0ff2baba-f4c9-4a22-9533-f3e390e2dab3	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.create	2026-09-30 11:03:02.608629+02
5dc9dd1b-017d-46dc-9610-96a09996ef3b	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.edit	2026-09-30 11:03:02.608629+02
f1f9b0bd-01b2-4ed9-bded-25a106786eb4	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.delete	2026-09-30 11:03:02.608629+02
11efbb1a-92ee-4cdd-9279-87684f0f9e55	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.approve	2026-09-30 11:03:02.608629+02
8e79a086-a036-4e26-9b61-ac2cb7994489	cc92d7e1-3f76-439d-b726-85a96790b7cb	gunnybag.print	2026-09-30 11:03:02.608629+02
53fa3e8a-43a2-425b-b107-1a7a341c586c	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.read	2026-09-30 11:03:02.608629+02
199ffd26-1b86-4995-98ea-70fb6f311176	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.create	2026-09-30 11:03:02.608629+02
7135e920-b6b5-48b7-a02e-06287b1ee39d	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.edit	2026-09-30 11:03:02.608629+02
f9aec750-d64e-4172-ab34-01c4a3325fb4	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.delete	2026-09-30 11:03:02.608629+02
94ca031e-e3b8-497d-baf2-07bb10138f25	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.approve	2026-09-30 11:03:02.608629+02
fdbf82f7-3f74-4351-8a7d-309264d406e9	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier.print	2026-09-30 11:03:02.608629+02
fe757675-a4b0-4f46-824b-04ecd27cd614	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.read	2026-09-30 11:03:02.608629+02
9d9b8648-ca29-41e8-8510-06b51eea7c2c	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.create	2026-09-30 11:03:02.608629+02
631dc885-dde4-461c-a6bf-91aa05db8ff0	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.edit	2026-09-30 11:03:02.608629+02
402a4652-5571-4fc1-a065-b2be390dadb6	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.delete	2026-09-30 11:03:02.608629+02
86b0aa64-aa97-448c-937d-75177ffa9945	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.approve	2026-09-30 11:03:02.608629+02
55e6f937-d68f-4b5c-8593-035f5325c2dc	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer.print	2026-09-30 11:03:02.608629+02
6bfe9f5c-4dd3-4c7f-8983-b93ff565a0e3	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.read	2026-09-30 11:03:02.608629+02
30a8c612-7f9a-453a-8318-a946d9b8b9bd	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.create	2026-09-30 11:03:02.608629+02
f68671a3-df20-4a73-ad62-f7a9add6f804	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.edit	2026-09-30 11:03:02.608629+02
670067fd-d86e-46bc-8fdf-adf8ca39e366	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.delete	2026-09-30 11:03:02.608629+02
3308e350-e208-457a-924b-78467723f43d	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.approve	2026-09-30 11:03:02.608629+02
e769afaf-9018-4701-a07c-ff5b8bf324f8	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour.print	2026-09-30 11:03:02.608629+02
8c126c8c-a59d-4f0d-a751-42350723dc53	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.read	2026-09-30 11:03:02.608629+02
cc10d556-c5c5-4dfc-8a5f-e41aaa6d109c	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.create	2026-09-30 11:03:02.608629+02
4f92f581-2ba7-4d98-a069-c0b37cfaf0ff	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.edit	2026-09-30 11:03:02.608629+02
644a39ef-74f1-4889-9d45-5b16779ebda2	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.delete	2026-09-30 11:03:02.608629+02
07b2a52d-41e4-4a9d-9a60-e6d21914f826	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.approve	2026-09-30 11:03:02.608629+02
a042328c-f18f-4d66-a598-6a7a8040b330	cc92d7e1-3f76-439d-b726-85a96790b7cb	bagpurchase.print	2026-09-30 11:03:02.608629+02
4447d48f-a2e9-487a-8db1-d6e4f48b061c	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.read	2026-09-30 11:03:02.608629+02
89494dd4-2bfc-4f4e-bddd-e23a79a96c20	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.create	2026-09-30 11:03:02.608629+02
81f870dd-3f0c-479e-a07c-e0e66cb111c1	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.edit	2026-09-30 11:03:02.608629+02
86927dc1-07c6-40d8-b59e-9527602993ad	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.delete	2026-09-30 11:03:02.608629+02
2e4114ba-7c70-4e0a-8acb-93d89796531b	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.approve	2026-09-30 11:03:02.608629+02
59e34079-bb6d-4a34-8cbb-b4f42ef1b0b5	cc92d7e1-3f76-439d-b726-85a96790b7cb	roles.print	2026-09-30 11:03:02.608629+02
0a341689-c405-4981-abbe-28d1117e9866	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.read	2026-09-30 11:03:02.608629+02
563d3231-622d-483f-99bd-fc97b1404c17	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.create	2026-09-30 11:03:02.608629+02
498e5cb0-89e3-4ddd-8257-6f2027cf16b4	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.edit	2026-09-30 11:03:02.608629+02
2dc5167b-05cb-4df6-b0cd-e1224354e825	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.delete	2026-09-30 11:03:02.608629+02
428b09fd-ad27-40f0-a11f-0afef8ba6403	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.approve	2026-09-30 11:03:02.608629+02
e92d25df-55f9-4d5d-85ca-93bea11f112f	cc92d7e1-3f76-439d-b726-85a96790b7cb	users.print	2026-09-30 11:03:02.608629+02
a1256710-d909-45dd-ab16-2db2ab2437fa	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.read	2026-09-30 11:03:02.608629+02
c53dea3c-7137-4e67-9f83-2861277823ee	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.create	2026-09-30 11:03:02.608629+02
acbecc3b-db07-4a50-b5bf-6c50f6bacfe6	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.edit	2026-09-30 11:03:02.608629+02
7036cd21-8783-4ec1-a86e-c64fb436fc17	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.delete	2026-09-30 11:03:02.608629+02
995053c1-b2b4-4eca-8480-88a5052836f1	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.approve	2026-09-30 11:03:02.608629+02
f83a387c-8358-49d8-8790-d6e17d13380b	cc92d7e1-3f76-439d-b726-85a96790b7cb	user-permission.print	2026-09-30 11:03:02.608629+02
4023d87c-e1cf-40f2-af3b-ba9fdbb1f7d9	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.read	2026-09-30 11:03:02.608629+02
88ee7c48-0a87-4162-b0fc-6016a5cd89ce	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.create	2026-09-30 11:03:02.608629+02
08b4282f-e173-40db-946f-12718d41d52f	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.edit	2026-09-30 11:03:02.608629+02
d49edf14-e7bd-4a5c-9fd9-a194169605b2	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.delete	2026-09-30 11:03:02.608629+02
aaedf292-0a4c-48f1-9f58-1be1e431de5c	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.approve	2026-09-30 11:03:02.608629+02
ccd7fc0f-0ee8-4c12-888a-19b6e2cad514	cc92d7e1-3f76-439d-b726-85a96790b7cb	branches.print	2026-09-30 11:03:02.608629+02
9a4e1e11-0007-48a8-b668-5fcfa0991b43	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.read	2026-09-30 11:03:02.608629+02
61cd92d4-30c5-4b50-bb3b-4f5478da7b58	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.create	2026-09-30 11:03:02.608629+02
1d4c5232-9b67-4b6a-b00f-6d4ad9ba3dcb	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.edit	2026-09-30 11:03:02.608629+02
253f8184-eff3-4ce6-a908-ff174ee2d135	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.delete	2026-09-30 11:03:02.608629+02
8de92e30-89a4-4a18-a79e-709cb5a82c81	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.approve	2026-09-30 11:03:02.608629+02
9b7fdbed-8a77-490a-a394-ced5aee1d888	cc92d7e1-3f76-439d-b726-85a96790b7cb	branch-master.print	2026-09-30 11:03:02.608629+02
14bf34b1-0247-4c93-9874-53dbf7cbd25a	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.read	2026-09-30 11:03:02.608629+02
aec4a97a-c264-4318-ba5d-3e227a549742	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.create	2026-09-30 11:03:02.608629+02
31cfaca7-32f2-4d48-a6ac-fd94e352f0c1	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.edit	2026-09-30 11:03:02.608629+02
e4e0c996-3a1b-45b3-a1ef-0bbcde1788d2	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.delete	2026-09-30 11:03:02.608629+02
144cb687-14a2-4098-a430-4f40c20e3798	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.approve	2026-09-30 11:03:02.608629+02
44642810-83d2-4caf-aed0-918117929e90	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-order.print	2026-09-30 11:03:02.608629+02
aa2faa0e-c961-4648-8560-eb694bd8f1e6	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.read	2026-09-30 11:03:02.608629+02
1f7d84a6-c238-4cc1-ac9f-4a21aa88d953	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.create	2026-09-30 11:03:02.608629+02
d81699ed-39c9-42d3-bfff-98878cb2e1f7	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.edit	2026-09-30 11:03:02.608629+02
71a87acc-3248-4501-993f-0d9551a73552	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.delete	2026-09-30 11:03:02.608629+02
81504e7c-094d-4607-a431-9e3deda5fb73	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.approve	2026-09-30 11:03:02.608629+02
b86d16d8-36e5-4888-a606-1201f05fa454	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-invoice.print	2026-09-30 11:03:02.608629+02
1e24a267-70d4-4833-a817-6f8ab2fae779	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.read	2026-09-30 11:03:02.608629+02
a98be896-a637-437d-ad6f-bdce3a4732fe	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.create	2026-09-30 11:03:02.608629+02
b42ae716-9772-477c-9720-889171b64406	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.edit	2026-09-30 11:03:02.608629+02
040e9cb6-24c2-4613-b6dd-85f103be96a7	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.delete	2026-09-30 11:03:02.608629+02
9119eebc-74d5-43e8-b340-53703a50ca72	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.approve	2026-09-30 11:03:02.608629+02
348f8ba7-f2c1-42f1-bde6-19e0ee47fc08	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales.print	2026-09-30 11:03:02.608629+02
b9989ea2-e33e-4afc-83d1-7f276b3f49e3	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.read	2026-09-30 11:03:02.608629+02
444a4771-3f3a-4492-8d8b-83a827e85a4a	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.create	2026-09-30 11:03:02.608629+02
857e0058-eb14-4005-99f5-af9f65a2e7d7	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.edit	2026-09-30 11:03:02.608629+02
baa3a4ce-bc2b-4b7d-84d0-cd5e51e8a6bc	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.delete	2026-09-30 11:03:02.608629+02
a82b0c3a-ce39-4723-a24a-bee59ff1bb1c	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.approve	2026-09-30 11:03:02.608629+02
d0a87b39-2c73-47a7-8cec-f6fc93f46bf3	cc92d7e1-3f76-439d-b726-85a96790b7cb	loading-dispatch.print	2026-09-30 11:03:02.608629+02
db09068f-ab45-41e2-b595-361d518f1151	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.read	2026-09-30 11:03:02.608629+02
e46e6eeb-6964-4d95-94e8-68fbe0f8eb07	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.create	2026-09-30 11:03:02.608629+02
b2e4854f-0306-4744-a574-4387d8be8b30	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.edit	2026-09-30 11:03:02.608629+02
8eae4d31-2749-49c0-acc7-f53241727114	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.delete	2026-09-30 11:03:02.608629+02
edcc4464-4e4f-4dda-969c-7706a1c48aca	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.approve	2026-09-30 11:03:02.608629+02
9128226e-3e5a-4f1a-bd3e-28f00726ee9f	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-receipt.print	2026-09-30 11:03:02.608629+02
8b11af8e-a183-4a54-8917-637bf1bfe89e	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.read	2026-09-30 11:03:02.608629+02
d5e2e8d1-8645-4618-9c73-2f417243702c	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.create	2026-09-30 11:03:02.608629+02
7e723851-6505-4848-86e6-ecf3b42fe492	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.edit	2026-09-30 11:03:02.608629+02
d82e9406-1a3d-426a-93ca-ab91e7ecf9ea	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.delete	2026-09-30 11:03:02.608629+02
cc8a0b52-6986-4428-a87a-82b1ae9fd6aa	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.approve	2026-09-30 11:03:02.608629+02
8ddb7d3e-6a18-474f-8b73-2babc8ccc7a0	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-payment.print	2026-09-30 11:03:02.608629+02
c8b71757-f55b-4d19-b11e-921f076f9424	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.read	2026-09-30 11:03:02.608629+02
a52a331e-cc26-422f-89fa-d01a57244483	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.create	2026-09-30 11:03:02.608629+02
d54f7319-1789-43aa-9316-7a3eee5b2e71	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.edit	2026-09-30 11:03:02.608629+02
23fb3c8b-60e4-463f-871b-2e62cc6c08ec	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.delete	2026-09-30 11:03:02.608629+02
1e703ee6-545e-4de0-bf68-56f91eecd522	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.approve	2026-09-30 11:03:02.608629+02
c54abfc3-8b79-4bde-9991-cb186df6e473	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance.print	2026-09-30 11:03:02.608629+02
20b9dd70-1a84-45e7-9a41-e72dd027bdde	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.read	2026-09-30 11:03:02.608629+02
d01bfe94-7ff7-4b98-bf00-2b8834549148	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.create	2026-09-30 11:03:02.608629+02
b1cb753e-5b32-4967-aa03-70e6371c868d	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.edit	2026-09-30 11:03:02.608629+02
db694b77-5f6a-4a16-8d13-d20922a2207b	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.delete	2026-09-30 11:03:02.608629+02
15866de4-c8e5-4b76-88d5-605974745ea4	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.approve	2026-09-30 11:03:02.608629+02
a516bae1-6538-4d97-8f1a-4ca73b689321	cc92d7e1-3f76-439d-b726-85a96790b7cb	cash-bank-expense.print	2026-09-30 11:03:02.608629+02
9e501963-7861-4807-bc80-c107613d134b	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.read	2026-09-30 11:03:02.608629+02
c6c20fe5-94b8-43c1-ac8a-d5e117ae27f0	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.create	2026-09-30 11:03:02.608629+02
85eaba58-113a-4d15-9017-09f13ee8ee5a	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.edit	2026-09-30 11:03:02.608629+02
0836de93-3247-42ac-b6f2-0215b4cfffc4	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.delete	2026-09-30 11:03:02.608629+02
ba8283de-ab60-41c7-802e-bc0a6407de2a	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.approve	2026-09-30 11:03:02.608629+02
f5aa2702-1e4c-44ee-a835-30de3b9fd680	cc92d7e1-3f76-439d-b726-85a96790b7cb	purchase-register.print	2026-09-30 11:03:02.608629+02
748c1795-5905-456e-8be6-45cf1061eb21	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.read	2026-09-30 11:03:02.608629+02
8309c44f-480b-48ca-a99e-e94459fff46c	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.create	2026-09-30 11:03:02.608629+02
2db9db67-8ebe-430a-bf2a-1e1200d69e70	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.edit	2026-09-30 11:03:02.608629+02
f1a704b6-3983-4975-a010-d19744941e76	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.delete	2026-09-30 11:03:02.608629+02
97fcdf9a-2f28-468f-8138-6282030381c2	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.approve	2026-09-30 11:03:02.608629+02
bd969308-1232-4ce4-ae19-41a771363c06	cc92d7e1-3f76-439d-b726-85a96790b7cb	sales-register.print	2026-09-30 11:03:02.608629+02
5d3107f4-8e5b-4a29-a3cf-613b79920103	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.read	2026-09-30 11:03:02.608629+02
a1587170-42ce-4fb1-9543-d32f2e2531c5	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.create	2026-09-30 11:03:02.608629+02
051b0d0d-1027-4d82-b06f-0ef456b9f2aa	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.edit	2026-09-30 11:03:02.608629+02
cd17b95b-217a-48cd-a885-aa62efffc0f1	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.delete	2026-09-30 11:03:02.608629+02
1dd2cbce-4798-40ea-88b2-f3063cf14b50	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.approve	2026-09-30 11:03:02.608629+02
2246c85a-0ced-463f-9b82-a5e3001af37d	cc92d7e1-3f76-439d-b726-85a96790b7cb	supplier-statement.print	2026-09-30 11:03:02.608629+02
60e90684-72e8-4f4f-ae04-6ad6c259f61d	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.read	2026-09-30 11:03:02.608629+02
d2df3121-42e4-452f-91e7-40ae4dee38b6	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.create	2026-09-30 11:03:02.608629+02
848af9ca-4750-4858-b90c-90499923b6a3	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.edit	2026-09-30 11:03:02.608629+02
b3fe3cf5-8212-461a-99fa-6cb1b4e0ac7a	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.delete	2026-09-30 11:03:02.608629+02
7a093dae-f471-4ba0-afab-946ea01db7cc	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.approve	2026-09-30 11:03:02.608629+02
52b3ec4d-b6f9-4085-864f-d5bc3eedc5b9	cc92d7e1-3f76-439d-b726-85a96790b7cb	customer-statement.print	2026-09-30 11:03:02.608629+02
b12c7fea-fb4e-4c85-a87d-a91993a2dc85	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.read	2026-09-30 11:03:02.608629+02
6dee3ba1-7cf4-46a8-9317-667a7b093ee1	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.create	2026-09-30 11:03:02.608629+02
5fe8571d-61e3-4243-9ff7-64e324900d5c	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.edit	2026-09-30 11:03:02.608629+02
993a5795-f2a3-470a-8829-320b6ad2c03c	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.delete	2026-09-30 11:03:02.608629+02
53ab76a3-7278-4d2e-8655-442ce3b4650c	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.approve	2026-09-30 11:03:02.608629+02
321cdb4f-d0e5-45fa-8f69-e822c1bee57a	cc92d7e1-3f76-439d-b726-85a96790b7cb	labour-attendance-report.print	2026-09-30 11:03:02.608629+02
56bcf1bf-d8bb-4847-b98f-c0a4be07deaf	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.read	2026-09-30 11:03:02.608629+02
8818b45d-a4a2-4a63-8e24-880bed8bc168	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.create	2026-09-30 11:03:02.608629+02
5ddfe240-b8ac-45c9-833d-cd7379a22197	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.edit	2026-09-30 11:03:02.608629+02
aa98ecbe-8c18-4b6c-aa39-7b6fb5eea9d7	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.delete	2026-09-30 11:03:02.608629+02
7ed65007-033c-4787-a39e-47dbf72b4de1	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.approve	2026-09-30 11:03:02.608629+02
a3749caa-124d-42cc-89b4-53ca1b904521	cc92d7e1-3f76-439d-b726-85a96790b7cb	pending-dispatch.print	2026-09-30 11:03:02.608629+02
6c50d525-0b60-4c2f-9ec0-1873c4271d73	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.read	2026-09-30 11:03:02.608629+02
873dc148-6ea8-4d00-9935-bd097378761d	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.create	2026-09-30 11:03:02.608629+02
c503c6c2-e4f5-414a-9761-45be5d636c01	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.edit	2026-09-30 11:03:02.608629+02
25005d07-a5ef-47b5-9f5d-e85b2c0c680c	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.delete	2026-09-30 11:03:02.608629+02
db4247b6-acad-4423-9197-7278ed726ddf	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.approve	2026-09-30 11:03:02.608629+02
d369dba0-2798-42f8-8f4c-3ad758bae5a4	cc92d7e1-3f76-439d-b726-85a96790b7cb	profit-loss.print	2026-09-30 11:03:02.608629+02
3363c1ca-6d17-42b6-9f23-7b1615763d5b	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.read	2026-09-30 11:03:02.608629+02
2d396377-7064-4964-ad57-6297905db9e1	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.create	2026-09-30 11:03:02.608629+02
dfd08206-83aa-48ef-9e03-847c9c35175c	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.edit	2026-09-30 11:03:02.608629+02
2cc54c74-d619-4fda-9b18-b60744aa61de	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.delete	2026-09-30 11:03:02.608629+02
e798698a-91aa-4253-bd11-457bdbac2a10	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.approve	2026-09-30 11:03:02.608629+02
d57a7bdf-ca61-42ac-9966-714ad6f8dace	cc92d7e1-3f76-439d-b726-85a96790b7cb	outstanding.print	2026-09-30 11:03:02.608629+02
31edafd7-f496-46d8-a3be-1b6c31b89ba7	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.read	2026-09-30 11:06:54.366329+02
9f5a2817-753e-4b47-a26b-43932f753c4b	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.create	2026-09-30 11:06:54.366329+02
b37e4b43-77a2-44c9-a3ed-e097e5ec4b62	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.edit	2026-09-30 11:06:54.366329+02
628e6a8e-6726-4c99-a1c0-5a04d7a14b5a	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.delete	2026-09-30 11:06:54.366329+02
02158422-8107-45df-b923-893fdf1c0c13	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.approve	2026-09-30 11:06:54.366329+02
7f0418eb-16f3-4fe6-af49-0a39a67e3b65	e606fc34-ac91-4cd1-8e5a-8441291f9569	dashboard.print	2026-09-30 11:06:54.366329+02
6778b113-5d5d-40b3-8a2f-ca4b7deb7858	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.read	2026-09-30 11:06:54.366329+02
a42b389b-0c04-4714-8018-38e20a96f72d	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.create	2026-09-30 11:06:54.366329+02
99bae713-7f1a-4a29-99eb-a0f4db8409b1	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.edit	2026-09-30 11:06:54.366329+02
b28258d3-1429-4cdf-8a19-577b699c8f01	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.delete	2026-09-30 11:06:54.366329+02
9a03993f-b3a3-4f26-8874-3608d383a4eb	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.approve	2026-09-30 11:06:54.366329+02
f640b7b3-2080-4cc6-9b97-655eb0799f81	e606fc34-ac91-4cd1-8e5a-8441291f9569	organization.print	2026-09-30 11:06:54.366329+02
073605f2-1e43-4811-b75e-5894e2e76717	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.read	2026-09-30 11:06:54.366329+02
217f2877-4bfc-45b5-81d8-24ea8dddb6ba	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.create	2026-09-30 11:06:54.366329+02
08944067-7116-4d3b-b377-5d2e8af8b581	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.edit	2026-09-30 11:06:54.366329+02
46f22a9b-a26e-4b39-a122-d53e12af40a4	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.delete	2026-09-30 11:06:54.366329+02
12c804c7-eaa8-4587-91a3-b578d99e7c11	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.approve	2026-09-30 11:06:54.366329+02
2293c434-6d55-4224-ad88-a2f87148ceb8	e606fc34-ac91-4cd1-8e5a-8441291f9569	item.print	2026-09-30 11:06:54.366329+02
262a61fb-dfa0-4f16-b846-6f7c620da0b9	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.read	2026-09-30 11:06:54.366329+02
5117ece0-30e6-4b00-a4f9-86a0b15a7eeb	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.create	2026-09-30 11:06:54.366329+02
41f601b2-bca2-4cda-9cf3-f9442af38e55	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.edit	2026-09-30 11:06:54.366329+02
bf1442d7-6946-459b-805e-b6c3d68fd4d7	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.delete	2026-09-30 11:06:54.366329+02
5f0f8619-0219-4ad7-9af5-b8a7524f2859	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.approve	2026-09-30 11:06:54.366329+02
ba383ab4-57c2-4d90-ba9c-c9554a6b7222	e606fc34-ac91-4cd1-8e5a-8441291f9569	gunnybag.print	2026-09-30 11:06:54.366329+02
c0ed3b3b-85d1-46f1-a7f2-01f371e862b5	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.read	2026-09-30 11:06:54.366329+02
0bbb2df0-7140-4c6e-9b27-c307c27bcacb	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.create	2026-09-30 11:06:54.366329+02
c81e5788-04fc-4119-b271-81f6cbea83c0	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.edit	2026-09-30 11:06:54.366329+02
6019a7f4-fef8-459b-8d68-e5e71786515d	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.delete	2026-09-30 11:06:54.366329+02
0eed0241-dff8-4ca6-b079-d2a3b4736651	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.approve	2026-09-30 11:06:54.366329+02
8c787791-aac1-48d2-9595-85dfb69f8e64	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier.print	2026-09-30 11:06:54.366329+02
2a3344af-c8ea-4c96-8581-89449135d6a9	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.read	2026-09-30 11:06:54.366329+02
333afa9e-446b-4667-89db-888cdb35d2e8	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.create	2026-09-30 11:06:54.366329+02
bf3e0eb5-32ac-474d-b349-39a64ad87ff7	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.edit	2026-09-30 11:06:54.366329+02
280cc099-0102-4a8b-87f0-b8c1a5105944	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.delete	2026-09-30 11:06:54.366329+02
a6a1e666-2d19-400f-8bdc-3f54f6a057c8	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.approve	2026-09-30 11:06:54.366329+02
8346f29f-8973-45a4-9509-5f7b01b185c3	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer.print	2026-09-30 11:06:54.366329+02
65f6ed41-fa7f-4b5c-af9d-52e4654a0c11	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.read	2026-09-30 11:06:54.366329+02
549a0f33-6352-4f43-bdce-376e3eb2ff70	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.create	2026-09-30 11:06:54.366329+02
570893f4-a820-4485-8f95-049fb2f6826c	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.edit	2026-09-30 11:06:54.366329+02
c8f23800-c461-45b1-be5d-99401051c808	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.delete	2026-09-30 11:06:54.366329+02
97dc17e8-4bf6-48ba-9122-5b966c4d373b	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.approve	2026-09-30 11:06:54.366329+02
4996b937-a49e-4db4-9599-97ec065c3685	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour.print	2026-09-30 11:06:54.366329+02
b0818cea-ba0a-43e3-b939-6c9a5a6adcc6	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.read	2026-09-30 11:06:54.366329+02
a6689785-0a1f-409f-af33-26af84f51bc2	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.create	2026-09-30 11:06:54.366329+02
042f9c93-aeca-41ed-b230-9f36a7afd855	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.edit	2026-09-30 11:06:54.366329+02
78005f84-1cad-47f2-9015-9f0f4a8bebcb	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.delete	2026-09-30 11:06:54.366329+02
93b70e0a-9f58-4a22-8f6b-3f3c3e9f2d3b	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.approve	2026-09-30 11:06:54.366329+02
f5aec259-c09e-43d3-8663-fe8b9d3a22b1	e606fc34-ac91-4cd1-8e5a-8441291f9569	bagpurchase.print	2026-09-30 11:06:54.366329+02
eeb84bc6-079e-4562-af4c-64ed94a1f4f2	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.read	2026-09-30 11:06:54.366329+02
fc95ff12-d143-4fc2-840a-5a97dd160dba	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.create	2026-09-30 11:06:54.366329+02
a1cdac6a-ade6-42ca-b0ea-01222e3814c6	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.edit	2026-09-30 11:06:54.366329+02
71f45149-e5af-4390-a302-bcce3ee34a81	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.delete	2026-09-30 11:06:54.366329+02
f7b0c392-d9f2-423a-a9ae-af40081ec1b8	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.approve	2026-09-30 11:06:54.366329+02
784a68b4-dfff-46f8-9c5b-122cddb60df1	e606fc34-ac91-4cd1-8e5a-8441291f9569	roles.print	2026-09-30 11:06:54.366329+02
b9b1e348-ef2b-4db3-b6b8-befe68650453	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.read	2026-09-30 11:06:54.366329+02
4a895616-da4f-40f4-8ef2-bee21e3b5bcd	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.create	2026-09-30 11:06:54.366329+02
f3f8f899-908f-4aef-af97-97f5d14ca464	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.edit	2026-09-30 11:06:54.366329+02
7801de6f-b858-48fc-9b53-98e41f5d690d	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.delete	2026-09-30 11:06:54.366329+02
5985412d-00d7-4487-ba91-010b0701011f	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.approve	2026-09-30 11:06:54.366329+02
77502620-44ca-411b-b967-5f5ceb0dae94	e606fc34-ac91-4cd1-8e5a-8441291f9569	users.print	2026-09-30 11:06:54.366329+02
38cd04d0-ab8b-4088-8ecd-1b21a2d02ecd	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.read	2026-09-30 11:06:54.366329+02
f06f8669-124f-4d45-8e58-2d2a7f67958f	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.create	2026-09-30 11:06:54.366329+02
69282542-1941-41c7-a17f-1f30d6d810ef	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.edit	2026-09-30 11:06:54.366329+02
9f1fa794-0663-49ee-a977-2831bdfdec7d	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.delete	2026-09-30 11:06:54.366329+02
92783932-caf1-485d-a883-949b9b1b1285	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.approve	2026-09-30 11:06:54.366329+02
c53efdae-2efc-4bbc-a5ed-85aebed23eaa	e606fc34-ac91-4cd1-8e5a-8441291f9569	user-permission.print	2026-09-30 11:06:54.366329+02
b39810a1-31bd-4f3e-a485-56355324ae7f	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.read	2026-09-30 11:06:54.366329+02
a686743d-bc3b-4c7e-a3f7-f925d1edb368	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.create	2026-09-30 11:06:54.366329+02
de224bfb-aaa5-4f09-8c2b-372f9f096586	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.edit	2026-09-30 11:06:54.366329+02
6fc69106-e59e-427d-8f45-e4b814d2e45b	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.delete	2026-09-30 11:06:54.366329+02
27782bab-bc9b-4264-8b8b-1eaa91b402dc	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.approve	2026-09-30 11:06:54.366329+02
5890827b-8ab1-4eab-9ffb-ad3b6cce20c2	e606fc34-ac91-4cd1-8e5a-8441291f9569	branches.print	2026-09-30 11:06:54.366329+02
7581002f-75d5-4750-8a7c-e88b7eec9b1a	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.read	2026-09-30 11:06:54.366329+02
5afa7fff-82db-48d9-a1fa-1eef86c50212	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.create	2026-09-30 11:06:54.366329+02
b441b6dc-5400-4848-b302-8e66ac9ecb0d	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.edit	2026-09-30 11:06:54.366329+02
db39d150-003f-4e04-9ec6-ca1a52c5ef74	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.delete	2026-09-30 11:06:54.366329+02
a7471433-4c3d-45ba-99f7-81fdc6000750	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.approve	2026-09-30 11:06:54.366329+02
e1a9309f-5c92-48a9-a16c-f6ebfb10b9ea	e606fc34-ac91-4cd1-8e5a-8441291f9569	branch-master.print	2026-09-30 11:06:54.366329+02
90574cf5-630f-4669-91df-fbe90b58cee7	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.read	2026-09-30 11:06:54.366329+02
f8551188-8c06-4058-9da8-056238b7c58b	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.create	2026-09-30 11:06:54.366329+02
c12994bd-7858-4738-a813-daf7a276e952	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.edit	2026-09-30 11:06:54.366329+02
cc8a5037-74e9-424d-967c-7ed84d1bc063	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.delete	2026-09-30 11:06:54.366329+02
d5e60f3b-ed29-4fe7-a5ee-1cc730a125ca	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.approve	2026-09-30 11:06:54.366329+02
ccc09001-f16a-4063-b05d-fc6acff8fb52	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-order.print	2026-09-30 11:06:54.366329+02
240f61b1-835e-47d5-b8e1-c5ee26cdf058	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.read	2026-09-30 11:06:54.366329+02
f5526531-14ce-468c-948f-9caf71c5d237	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.create	2026-09-30 11:06:54.366329+02
818032fd-bee1-41aa-9cae-5cde2e7cd3c3	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.edit	2026-09-30 11:06:54.366329+02
2d8f0de5-002e-411d-8a37-03ceb044e2ac	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.delete	2026-09-30 11:06:54.366329+02
8311d35a-9515-4f0d-aea7-bf56d0e2c328	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.approve	2026-09-30 11:06:54.366329+02
0fb499a2-e9d6-4859-87a4-8d2824ec25b3	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-invoice.print	2026-09-30 11:06:54.366329+02
289759c6-5f82-4511-959b-d473c1264dcc	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.read	2026-09-30 11:06:54.366329+02
75d93285-cf83-4085-ad03-3cae57cd35c0	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.create	2026-09-30 11:06:54.366329+02
f86d1fb8-1292-49b9-a9d5-595bcac644f8	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.edit	2026-09-30 11:06:54.366329+02
021f7419-53db-4000-bf0d-75c2f7b842d8	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.delete	2026-09-30 11:06:54.366329+02
e3317c8e-6ab7-49aa-9a66-05a6198bbc4c	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.approve	2026-09-30 11:06:54.366329+02
5c3374ad-fdfc-4689-81da-f2e4271ba433	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales.print	2026-09-30 11:06:54.366329+02
7433fb9b-ea9c-424f-876d-c07893602739	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.read	2026-09-30 11:06:54.366329+02
94abd32b-7477-4a0c-930c-2414c9915b58	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.create	2026-09-30 11:06:54.366329+02
bde82b79-7940-4d3b-924d-dcf9f20c6e32	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.edit	2026-09-30 11:06:54.366329+02
3121fd88-64d9-4d66-8803-1ab86df1284c	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.delete	2026-09-30 11:06:54.366329+02
6c4201ee-e3a6-46f3-b68c-5d45c1bf7bd9	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.approve	2026-09-30 11:06:54.366329+02
fa4d4579-69bf-4dc5-8607-a82bc07c5799	e606fc34-ac91-4cd1-8e5a-8441291f9569	loading-dispatch.print	2026-09-30 11:06:54.366329+02
5f9f5b6f-138d-4ba7-bb17-5aed2e8944a4	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.read	2026-09-30 11:06:54.366329+02
fbf5cac0-3266-4e72-b768-1c3df2a8baad	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.create	2026-09-30 11:06:54.366329+02
091355e2-29c7-4498-be8e-59d766e5076f	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.edit	2026-09-30 11:06:54.366329+02
6e1e9a68-0a77-4447-9b17-88a6ac42c562	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.delete	2026-09-30 11:06:54.366329+02
7df1bf41-4289-4ae6-9de3-93596f56cf16	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.approve	2026-09-30 11:06:54.366329+02
5f342de2-7e5e-4549-ad81-b3b6d531d5d1	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-receipt.print	2026-09-30 11:06:54.366329+02
32a66a2c-a491-478a-a43f-0eed8fdec47d	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.read	2026-09-30 11:06:54.366329+02
e7c9d4ac-ce7b-4e8d-8e5e-2d0b0b5b8160	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.create	2026-09-30 11:06:54.366329+02
03a587d6-01c0-4760-9718-58ca9ca2e855	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.edit	2026-09-30 11:06:54.366329+02
d74fc307-60da-4157-87fd-cce460ba2fd6	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.delete	2026-09-30 11:06:54.366329+02
76cc4468-efbe-4503-b54c-c2d94f3dcac6	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.approve	2026-09-30 11:06:54.366329+02
68c33fb1-7995-43f3-814e-3242f88729c2	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-payment.print	2026-09-30 11:06:54.366329+02
73d3159f-b483-4e6e-b875-711e53be4917	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.read	2026-09-30 11:06:54.366329+02
b50272be-ab4c-4223-af9a-b7d57a65786e	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.create	2026-09-30 11:06:54.366329+02
d5d10602-c568-4fd4-aff2-3ba55da5cdf8	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.edit	2026-09-30 11:06:54.366329+02
51c204ea-d07a-427d-9172-2dde5166314d	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.delete	2026-09-30 11:06:54.366329+02
bc6f1588-23d7-4f03-babd-dea2b653e586	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.approve	2026-09-30 11:06:54.366329+02
f97a16dd-3dca-4a00-8150-de4a1a0a5086	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance.print	2026-09-30 11:06:54.366329+02
69cd287f-2b19-4b04-8005-e106e29111bd	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.read	2026-09-30 11:06:54.366329+02
0fa90624-db46-4bca-91c7-3d4e69ec157d	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.create	2026-09-30 11:06:54.366329+02
d8e33365-ff56-4654-bb64-aad93db1c903	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.edit	2026-09-30 11:06:54.366329+02
2f2eedd0-abb6-4d4e-8f3c-2a92e1b085de	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.delete	2026-09-30 11:06:54.366329+02
397475c0-74de-4feb-8720-3ed7a5e4efe2	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.approve	2026-09-30 11:06:54.366329+02
c02bcdec-9a11-4c35-9bdc-65819f5d8994	e606fc34-ac91-4cd1-8e5a-8441291f9569	cash-bank-expense.print	2026-09-30 11:06:54.366329+02
32b0c4de-5b87-4aa2-8b61-3b5e19bc4722	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.read	2026-09-30 11:06:54.366329+02
b5f494f9-362e-4239-b7c4-e198757bf165	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.create	2026-09-30 11:06:54.366329+02
ffc0b45a-0a64-4624-855c-b3bc9d80f41d	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.edit	2026-09-30 11:06:54.366329+02
769fdd86-79d9-4957-92a1-83b246b38b74	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.delete	2026-09-30 11:06:54.366329+02
6a6f27e4-4334-4f10-8c65-bbaaac6283d2	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.approve	2026-09-30 11:06:54.366329+02
5b44f151-7165-4c29-82ab-d673655e0356	e606fc34-ac91-4cd1-8e5a-8441291f9569	purchase-register.print	2026-09-30 11:06:54.366329+02
bef5dcfc-2144-4cf5-8272-1d6eb32ec92d	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.read	2026-09-30 11:06:54.366329+02
7090a63d-904e-4019-bb55-a9eb6f715d84	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.create	2026-09-30 11:06:54.366329+02
319709b1-aef9-4e45-8070-f1f437862724	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.edit	2026-09-30 11:06:54.366329+02
d64d9699-1d3a-4f97-9456-c6fc4b981035	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.delete	2026-09-30 11:06:54.366329+02
74c9e633-a5ae-4ec4-865f-831a42c65c58	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.approve	2026-09-30 11:06:54.366329+02
a30da490-91a8-4548-9148-0f8b71b62730	e606fc34-ac91-4cd1-8e5a-8441291f9569	sales-register.print	2026-09-30 11:06:54.366329+02
96b3374f-0238-4f8d-add5-dd5ab0d330bb	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.read	2026-09-30 11:06:54.366329+02
c155bc42-b041-4f8b-b2fe-e0f835a3f088	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.create	2026-09-30 11:06:54.366329+02
d46b305f-1893-4d2d-a827-874e67cca43f	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.edit	2026-09-30 11:06:54.366329+02
81d7be55-380c-4935-9188-da8ebf126b90	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.delete	2026-09-30 11:06:54.366329+02
3865a0ca-d8ec-48de-836a-7f6959b71187	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.approve	2026-09-30 11:06:54.366329+02
89dd2d17-b0b4-4132-9ae0-d3969c8b104d	e606fc34-ac91-4cd1-8e5a-8441291f9569	supplier-statement.print	2026-09-30 11:06:54.366329+02
f29b66f4-c469-4316-9ee1-e23cfbaef905	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.read	2026-09-30 11:06:54.366329+02
e70cfed9-5023-43aa-b512-866f0c4bbdc7	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.create	2026-09-30 11:06:54.366329+02
be937a78-9f8c-4868-a272-eb54da13747e	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.edit	2026-09-30 11:06:54.366329+02
5b2b2c29-c90e-4681-86e3-2909dd3bdd58	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.delete	2026-09-30 11:06:54.366329+02
35f48ac5-b7cc-4087-bc7c-028e10d00015	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.approve	2026-09-30 11:06:54.366329+02
1cf0af45-6cd7-4e74-9e97-8e03dc29eaec	e606fc34-ac91-4cd1-8e5a-8441291f9569	customer-statement.print	2026-09-30 11:06:54.366329+02
6090c80b-835f-428e-8b6e-a2af71793815	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.read	2026-09-30 11:06:54.366329+02
bcff39cb-ea3c-4696-853b-7f7637169080	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.create	2026-09-30 11:06:54.366329+02
4215533a-33a2-4d5b-9c98-67f6c8b9d7ee	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.edit	2026-09-30 11:06:54.366329+02
3c4cb368-5c2d-481b-b221-eb6d04748c08	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.delete	2026-09-30 11:06:54.366329+02
7e6922a3-761c-4dd4-9b7c-c05799213ba8	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.approve	2026-09-30 11:06:54.366329+02
c4a75d2d-fabb-47cd-ac0f-66298df24c5d	e606fc34-ac91-4cd1-8e5a-8441291f9569	labour-attendance-report.print	2026-09-30 11:06:54.366329+02
7eaa3776-edce-4256-abbf-1c612fe1b82f	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.read	2026-09-30 11:06:54.366329+02
29e49119-2cc7-4517-9e79-d6dd95242ac4	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.create	2026-09-30 11:06:54.366329+02
1ee709e1-431d-4e3c-9339-a234ba099df6	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.edit	2026-09-30 11:06:54.366329+02
6074a5b3-693f-4541-80ef-56c946d56f59	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.delete	2026-09-30 11:06:54.366329+02
9b9919f8-9503-4b52-850c-924577ad64c1	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.approve	2026-09-30 11:06:54.366329+02
73cad687-e7a4-4a61-9337-3e3383fe01d4	e606fc34-ac91-4cd1-8e5a-8441291f9569	pending-dispatch.print	2026-09-30 11:06:54.366329+02
4ba9e341-e47e-4d06-ab72-63ed2ec88c02	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.read	2026-09-30 11:06:54.366329+02
c4ca3692-0db0-4541-867c-501bf1f6fed2	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.create	2026-09-30 11:06:54.366329+02
7cc667d8-2642-455e-bbda-02dc150fbbeb	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.edit	2026-09-30 11:06:54.366329+02
7031c4df-8786-4f52-8819-65de12c7eabc	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.delete	2026-09-30 11:06:54.366329+02
bd855ba6-6164-4622-a773-638b86167fc1	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.approve	2026-09-30 11:06:54.366329+02
0a9925ba-1866-4161-a80a-97f25a734eb7	e606fc34-ac91-4cd1-8e5a-8441291f9569	profit-loss.print	2026-09-30 11:06:54.366329+02
7be76716-0f4b-4362-a64d-2040559f521e	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.read	2026-09-30 11:06:54.366329+02
188265c4-4e27-42b6-862d-bf59bb34d33c	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.create	2026-09-30 11:06:54.366329+02
6ea114f5-1968-4a85-a2af-7822fac0329d	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.edit	2026-09-30 11:06:54.366329+02
b29aaf44-5db9-4cae-bce2-6714c6d736a2	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.delete	2026-09-30 11:06:54.366329+02
b16924fd-befa-4570-8565-70eeed9014bf	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.approve	2026-09-30 11:06:54.366329+02
88cd2d12-f1a3-4c12-8242-d259fecbb3e8	e606fc34-ac91-4cd1-8e5a-8441291f9569	outstanding.print	2026-09-30 11:06:54.366329+02
0aced589-8efa-40a4-b1ed-f256cca0a395	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.read	2026-09-30 11:07:46.735778+02
6930c267-b74f-45fd-8a5d-4c45700c5396	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.create	2026-09-30 11:07:46.735778+02
7ea3d879-4181-4487-9ae5-031f114e67c4	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.edit	2026-09-30 11:07:46.735778+02
3f922cae-464a-48eb-aecf-201d43f60b8b	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.delete	2026-09-30 11:07:46.735778+02
92fc3a10-4b24-400c-9ed8-a8bb65c841a0	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.approve	2026-09-30 11:07:46.735778+02
4eb9e21d-fcf3-4f07-b6f3-fbcb34ff5095	6358e26c-9736-41ba-94b7-77450cb3477b	dashboard.print	2026-09-30 11:07:46.735778+02
fff52008-adbe-4483-82c9-3ca159eb3492	6358e26c-9736-41ba-94b7-77450cb3477b	organization.read	2026-09-30 11:07:46.735778+02
48a36b95-4f09-4d48-94e6-43dbca79059a	6358e26c-9736-41ba-94b7-77450cb3477b	organization.create	2026-09-30 11:07:46.735778+02
b1c1990b-5ec7-4177-973d-6430cbd6b5d5	6358e26c-9736-41ba-94b7-77450cb3477b	organization.edit	2026-09-30 11:07:46.735778+02
3abc891e-ccba-427e-80a7-a4d3aa3b012a	6358e26c-9736-41ba-94b7-77450cb3477b	organization.delete	2026-09-30 11:07:46.735778+02
05e29c0d-632e-4d35-b8c2-8f01a05ccbad	6358e26c-9736-41ba-94b7-77450cb3477b	organization.approve	2026-09-30 11:07:46.735778+02
2d8a65f4-5a5d-45f7-a233-d97bbe7c7d42	6358e26c-9736-41ba-94b7-77450cb3477b	organization.print	2026-09-30 11:07:46.735778+02
6131bfa3-32ac-4928-99bb-2fb603aa82b2	6358e26c-9736-41ba-94b7-77450cb3477b	item.read	2026-09-30 11:07:46.735778+02
f91c2032-43a7-486d-918b-9bf180bbbb38	6358e26c-9736-41ba-94b7-77450cb3477b	item.create	2026-09-30 11:07:46.735778+02
0a6950d3-f954-4fb0-9c3d-80a4ac507bb4	6358e26c-9736-41ba-94b7-77450cb3477b	item.edit	2026-09-30 11:07:46.735778+02
dca1cb54-0ef7-417f-94d0-cddd6ef75193	6358e26c-9736-41ba-94b7-77450cb3477b	item.delete	2026-09-30 11:07:46.735778+02
5655e3a4-38bc-47da-9699-adb3567729e5	6358e26c-9736-41ba-94b7-77450cb3477b	item.approve	2026-09-30 11:07:46.735778+02
33dc6fc1-1e38-485a-a7e8-62a94b003313	6358e26c-9736-41ba-94b7-77450cb3477b	item.print	2026-09-30 11:07:46.735778+02
2abf829a-bf52-46c2-9ad3-6e74ee742e1b	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.read	2026-09-30 11:07:46.735778+02
66b6a28c-156b-4474-9ef7-74a4e432b8e5	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.create	2026-09-30 11:07:46.735778+02
b03015dd-33da-4bd2-8263-a35da3461d70	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.edit	2026-09-30 11:07:46.735778+02
36bfd29e-cbe6-4c5b-ad63-0bafd4c84819	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.delete	2026-09-30 11:07:46.735778+02
0e4b8418-8337-40c9-bfed-e6a2bba949f1	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.approve	2026-09-30 11:07:46.735778+02
26219164-920b-4ca5-8a1b-67dd9da6c8a1	6358e26c-9736-41ba-94b7-77450cb3477b	gunnybag.print	2026-09-30 11:07:46.735778+02
7bae8ded-f35f-488f-9f7c-62238059005b	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.read	2026-09-30 11:07:46.735778+02
f6e116bf-75d5-4d59-a6c5-550a10dfd84f	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.create	2026-09-30 11:07:46.735778+02
6ce3ed92-f9fc-48ca-8e21-fc49c869e0fc	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.edit	2026-09-30 11:07:46.735778+02
196d5724-1604-41c6-b759-050bf6078d98	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.delete	2026-09-30 11:07:46.735778+02
b8f0bc9f-8c2b-48f8-9c9c-a55fd5434e78	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.approve	2026-09-30 11:07:46.735778+02
4a2c2984-f758-41f2-91e0-c31b85be4cc4	6358e26c-9736-41ba-94b7-77450cb3477b	supplier.print	2026-09-30 11:07:46.735778+02
217ded22-dc19-4b12-b5e8-456fd293ee6c	6358e26c-9736-41ba-94b7-77450cb3477b	customer.read	2026-09-30 11:07:46.735778+02
685a99cc-7a9c-4617-b60b-2276acdddeea	6358e26c-9736-41ba-94b7-77450cb3477b	customer.create	2026-09-30 11:07:46.735778+02
1008fcf1-165d-46e1-9aa0-2ae003748c44	6358e26c-9736-41ba-94b7-77450cb3477b	customer.edit	2026-09-30 11:07:46.735778+02
4c7a1365-2043-4f6d-bb02-872154dc08b2	6358e26c-9736-41ba-94b7-77450cb3477b	customer.delete	2026-09-30 11:07:46.735778+02
b685d7a6-1682-4a6e-b9fc-f99ed60be26f	6358e26c-9736-41ba-94b7-77450cb3477b	customer.approve	2026-09-30 11:07:46.735778+02
c868faa8-bba3-43b0-a79f-c2c765db015f	6358e26c-9736-41ba-94b7-77450cb3477b	customer.print	2026-09-30 11:07:46.735778+02
eea7a7eb-4f37-4edc-8a48-c076faf2edd7	6358e26c-9736-41ba-94b7-77450cb3477b	labour.read	2026-09-30 11:07:46.735778+02
f5af42b4-3cd0-4bf3-a429-c1f014c4f26a	6358e26c-9736-41ba-94b7-77450cb3477b	labour.create	2026-09-30 11:07:46.735778+02
36e446af-b3a9-44dc-a38c-bb058dfcf5d1	6358e26c-9736-41ba-94b7-77450cb3477b	labour.edit	2026-09-30 11:07:46.735778+02
7fde5be8-a424-4602-8e91-09d49d8e55c5	6358e26c-9736-41ba-94b7-77450cb3477b	labour.delete	2026-09-30 11:07:46.735778+02
5c13210d-aec7-4a50-866f-b5aa25f8e471	6358e26c-9736-41ba-94b7-77450cb3477b	labour.approve	2026-09-30 11:07:46.735778+02
8fff6dd2-f35c-4cad-842f-f4b716531c64	6358e26c-9736-41ba-94b7-77450cb3477b	labour.print	2026-09-30 11:07:46.735778+02
f3af56e5-1fde-42b0-98d5-478e87c39957	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.read	2026-09-30 11:07:46.735778+02
31203324-8b9f-40a0-ad90-c66b9ff1cecd	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.create	2026-09-30 11:07:46.735778+02
b9a7e8e5-76af-4444-ab38-54f963175e6b	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.edit	2026-09-30 11:07:46.735778+02
a4e11e52-d1de-45de-9a64-71fd9389702e	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.delete	2026-09-30 11:07:46.735778+02
0a162550-eb40-469c-b0f6-039c5c61db97	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.approve	2026-09-30 11:07:46.735778+02
6f38881a-40a4-4dc8-9dc2-cd7a4b0bb405	6358e26c-9736-41ba-94b7-77450cb3477b	bagpurchase.print	2026-09-30 11:07:46.735778+02
bdea4229-8255-4ff9-bc75-01fa4a15c37c	6358e26c-9736-41ba-94b7-77450cb3477b	roles.read	2026-09-30 11:07:46.735778+02
65c631dc-9f0d-4092-b2fe-8c52f4b0afff	6358e26c-9736-41ba-94b7-77450cb3477b	roles.create	2026-09-30 11:07:46.735778+02
daf1c396-bdc9-4c17-9f81-b30ed70cf26f	6358e26c-9736-41ba-94b7-77450cb3477b	roles.edit	2026-09-30 11:07:46.735778+02
fc894229-40b4-432d-8afb-084e5b0236b2	6358e26c-9736-41ba-94b7-77450cb3477b	roles.delete	2026-09-30 11:07:46.735778+02
163278d6-22ab-4d66-86ff-7a4290a49abb	6358e26c-9736-41ba-94b7-77450cb3477b	roles.approve	2026-09-30 11:07:46.735778+02
2d9f470d-37e6-44f7-ab8c-fc2d89d78e60	6358e26c-9736-41ba-94b7-77450cb3477b	roles.print	2026-09-30 11:07:46.735778+02
7f303f59-9367-4444-9aaf-44fc622a9288	6358e26c-9736-41ba-94b7-77450cb3477b	users.read	2026-09-30 11:07:46.735778+02
0d14931a-0cda-4869-9d8d-d81d7480d2e1	6358e26c-9736-41ba-94b7-77450cb3477b	users.create	2026-09-30 11:07:46.735778+02
a7dcce07-f32c-4477-b506-5ac387cc6a3b	6358e26c-9736-41ba-94b7-77450cb3477b	users.edit	2026-09-30 11:07:46.735778+02
b6fc004e-e1b0-4724-b217-b447975e3a70	6358e26c-9736-41ba-94b7-77450cb3477b	users.delete	2026-09-30 11:07:46.735778+02
aa1ea2a9-0d3a-4e00-9f94-878712b0d9b2	6358e26c-9736-41ba-94b7-77450cb3477b	users.approve	2026-09-30 11:07:46.735778+02
d5196704-a403-4e72-a097-d5c477dd0147	6358e26c-9736-41ba-94b7-77450cb3477b	users.print	2026-09-30 11:07:46.735778+02
bf6c95d0-8c3f-4d85-a431-c9c2da90d3f8	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.read	2026-09-30 11:07:46.735778+02
c5bdf93c-010b-4b49-9070-9a5fe50600eb	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.create	2026-09-30 11:07:46.735778+02
49bea7e0-b7ec-4058-a79c-30d7df7a9153	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.edit	2026-09-30 11:07:46.735778+02
41c4b509-3473-4fee-b5a8-9b2ef7d5ee1b	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.delete	2026-09-30 11:07:46.735778+02
2f76458a-d2b1-4183-94d0-c988491943d7	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.approve	2026-09-30 11:07:46.735778+02
fa54126c-6751-46d4-9f31-d79bcbf64c9c	6358e26c-9736-41ba-94b7-77450cb3477b	user-permission.print	2026-09-30 11:07:46.735778+02
81b66b3b-a209-434c-b785-b0398052ec80	6358e26c-9736-41ba-94b7-77450cb3477b	branches.read	2026-09-30 11:07:46.735778+02
1fab3b01-8169-4bde-b6bf-0cc83f98d096	6358e26c-9736-41ba-94b7-77450cb3477b	branches.create	2026-09-30 11:07:46.735778+02
974ea6e9-adbc-4c08-ac86-64ef80ee4d14	6358e26c-9736-41ba-94b7-77450cb3477b	branches.edit	2026-09-30 11:07:46.735778+02
7f3f59e6-8277-4a52-9f53-38fab665904f	6358e26c-9736-41ba-94b7-77450cb3477b	branches.delete	2026-09-30 11:07:46.735778+02
1974a3d8-e9fd-4ac4-8553-72ff1d23afca	6358e26c-9736-41ba-94b7-77450cb3477b	branches.approve	2026-09-30 11:07:46.735778+02
b0bd0747-3aee-4150-98c2-472cb5f97ad8	6358e26c-9736-41ba-94b7-77450cb3477b	branches.print	2026-09-30 11:07:46.735778+02
05ddb030-6a97-4d74-81f1-977d38ca31e5	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.read	2026-09-30 11:07:46.735778+02
29fe2db8-2648-403b-af3d-809a522349c6	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.create	2026-09-30 11:07:46.735778+02
c71a17bb-670f-49b6-ae19-0fe5d34d8c1e	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.edit	2026-09-30 11:07:46.735778+02
2d04725e-b154-4a9c-90ca-a9fb91c8127e	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.delete	2026-09-30 11:07:46.735778+02
cb8d2a3c-5e1b-46e9-ad4d-1da0153fa35d	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.approve	2026-09-30 11:07:46.735778+02
f94d9416-d2e0-4ff0-8f7f-90b6fb6bf4ad	6358e26c-9736-41ba-94b7-77450cb3477b	branch-master.print	2026-09-30 11:07:46.735778+02
9076b229-475e-4302-9724-d910520edc37	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.read	2026-09-30 11:07:46.735778+02
9429451b-0b56-459d-9f82-bb438af9579d	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.create	2026-09-30 11:07:46.735778+02
94c0f4db-4915-46b6-9b2b-425d70902457	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.edit	2026-09-30 11:07:46.735778+02
22541c58-cf14-4727-b996-b22f7c9ee822	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.delete	2026-09-30 11:07:46.735778+02
e2c3c514-c49a-4ee9-a624-922ff708286d	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.approve	2026-09-30 11:07:46.735778+02
8291b401-ccfd-4a68-b054-2c5013a00bce	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-order.print	2026-09-30 11:07:46.735778+02
45eea2d7-2c3b-4da8-82c8-84c0ae6cc0e4	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.read	2026-09-30 11:07:46.735778+02
74b15433-5ebf-4a67-979c-24d234557ea7	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.create	2026-09-30 11:07:46.735778+02
489569a7-5f2e-4185-a34a-8fd5c6cf4936	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.edit	2026-09-30 11:07:46.735778+02
ba7a7db5-f5dd-429f-99bc-b5be9d7f65f6	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.delete	2026-09-30 11:07:46.735778+02
e0c3df28-e331-4cf8-93b4-1a6488c70d5a	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.approve	2026-09-30 11:07:46.735778+02
0546bfb5-36e2-4bef-aa95-bbd4a427a218	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-invoice.print	2026-09-30 11:07:46.735778+02
aa7d6821-ee8a-4137-9a69-738d302117fa	6358e26c-9736-41ba-94b7-77450cb3477b	sales.read	2026-09-30 11:07:46.735778+02
2cbeb453-b2cd-4650-b332-168f2a0fc374	6358e26c-9736-41ba-94b7-77450cb3477b	sales.create	2026-09-30 11:07:46.735778+02
e5e98f36-40c6-45ed-9cd9-dac91337c192	6358e26c-9736-41ba-94b7-77450cb3477b	sales.edit	2026-09-30 11:07:46.735778+02
6ac70959-78f3-403a-824f-e0c246ce7f07	6358e26c-9736-41ba-94b7-77450cb3477b	sales.delete	2026-09-30 11:07:46.735778+02
8ac570e7-2dbd-47e5-ade3-008414d79d50	6358e26c-9736-41ba-94b7-77450cb3477b	sales.approve	2026-09-30 11:07:46.735778+02
8881dcd8-b122-4c6c-ab29-fb17ca795a7f	6358e26c-9736-41ba-94b7-77450cb3477b	sales.print	2026-09-30 11:07:46.735778+02
aedca00e-2d82-45c7-b9a7-c5902333c3f5	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.read	2026-09-30 11:07:46.735778+02
ce0a6b36-04fb-423c-acbd-9f0a5dfc1b47	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.create	2026-09-30 11:07:46.735778+02
d2c56413-831a-48a3-82f1-4d488b1f137c	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.edit	2026-09-30 11:07:46.735778+02
9c4873ac-4e97-4b9f-b660-5e80e7ad2ca9	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.delete	2026-09-30 11:07:46.735778+02
d5bb8c72-620a-4d03-ac48-63bad365487a	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.approve	2026-09-30 11:07:46.735778+02
401cd26c-7077-464f-8b24-bc7d7a19de14	6358e26c-9736-41ba-94b7-77450cb3477b	loading-dispatch.print	2026-09-30 11:07:46.735778+02
010bb9aa-fc96-4e30-984c-0231aef71cb5	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.read	2026-09-30 11:07:46.735778+02
6da9ea5f-426c-4b66-af05-38673b6e7d3a	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.create	2026-09-30 11:07:46.735778+02
56587c41-c57d-417f-85e5-ac6883ec262e	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.edit	2026-09-30 11:07:46.735778+02
2f69ec12-20c7-48d4-b75b-5562c336b8d7	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.delete	2026-09-30 11:07:46.735778+02
fcb7e48f-ef75-4866-86e3-5d5a3629e5da	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.approve	2026-09-30 11:07:46.735778+02
31953d87-b806-4591-8d9d-cbdd9705d185	6358e26c-9736-41ba-94b7-77450cb3477b	customer-receipt.print	2026-09-30 11:07:46.735778+02
fc74bdbf-5592-42b0-93c0-4956544e1f2d	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.read	2026-09-30 11:07:46.735778+02
419eca5d-2a3c-4165-bf89-773c3ad4589a	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.create	2026-09-30 11:07:46.735778+02
df8c753f-cffb-4355-be60-cf9f18899cdf	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.edit	2026-09-30 11:07:46.735778+02
c758bcbd-a288-497c-bbc8-3ec64b2689e6	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.delete	2026-09-30 11:07:46.735778+02
b3647a1f-316d-426c-9034-9e06044d55db	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.approve	2026-09-30 11:07:46.735778+02
d684a5fc-ccea-4fd2-9c9a-8e603f4f9a6c	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-payment.print	2026-09-30 11:07:46.735778+02
57bb233b-60bd-4496-8185-fa6cd2e4a446	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.read	2026-09-30 11:07:46.735778+02
cdfe6a86-e61d-4c32-98b1-4529c812811e	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.create	2026-09-30 11:07:46.735778+02
4475b0a8-47ff-4df6-a555-bb66d2d7043f	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.edit	2026-09-30 11:07:46.735778+02
4720dd85-b828-4d4d-b5ae-80ba1b94db38	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.delete	2026-09-30 11:07:46.735778+02
1f8a6a8f-5771-4c73-8024-d44b5f9f2280	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.approve	2026-09-30 11:07:46.735778+02
d6ae852a-d828-4a43-9d43-0f280cc16ca1	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance.print	2026-09-30 11:07:46.735778+02
6998648a-8bce-40a8-8a51-e5132a2fa856	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.read	2026-09-30 11:07:46.735778+02
0bf6a63f-8e19-4409-862e-ad9496823f96	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.create	2026-09-30 11:07:46.735778+02
d8a71a8c-80ec-44cd-95c7-81e4ef1a30ba	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.edit	2026-09-30 11:07:46.735778+02
fdf0d269-d3f0-43f4-bee6-718133ba3509	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.delete	2026-09-30 11:07:46.735778+02
904d0f4a-42f1-415d-b9f3-d1ed578cfb00	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.approve	2026-09-30 11:07:46.735778+02
30478634-8ba7-4aa0-94b2-91eca09634fe	6358e26c-9736-41ba-94b7-77450cb3477b	cash-bank-expense.print	2026-09-30 11:07:46.735778+02
0ece252f-4b76-498c-882e-56340d95d0fe	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.read	2026-09-30 11:07:46.735778+02
10db07ec-ff86-456a-9219-2e8e46312fd0	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.create	2026-09-30 11:07:46.735778+02
262788d8-7e80-48eb-a4ca-1c9a21d34965	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.edit	2026-09-30 11:07:46.735778+02
14ac90e3-cb94-4566-8758-e8dfdb459d80	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.delete	2026-09-30 11:07:46.735778+02
b848a852-4a1f-4899-9fe8-bcbbfd9f1a4e	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.approve	2026-09-30 11:07:46.735778+02
ee7421ed-d38f-4ad4-aa18-9af7f567cc63	6358e26c-9736-41ba-94b7-77450cb3477b	purchase-register.print	2026-09-30 11:07:46.735778+02
1802208c-f179-42e4-b4b4-05ce11f1f39d	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.read	2026-09-30 11:07:46.735778+02
217d8745-5903-4c7c-af44-91e3a4fdf9bd	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.create	2026-09-30 11:07:46.735778+02
f56b7f33-7b61-41f2-b8c8-02633c0b7602	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.edit	2026-09-30 11:07:46.735778+02
33169bc9-7b49-4116-b5e3-01701f03ed08	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.delete	2026-09-30 11:07:46.735778+02
e0b622fa-3602-4783-ab30-3835cca3a026	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.approve	2026-09-30 11:07:46.735778+02
fcbfe211-4fba-4b22-a8c8-d72760ff8091	6358e26c-9736-41ba-94b7-77450cb3477b	sales-register.print	2026-09-30 11:07:46.735778+02
d606709e-b851-41ff-adf3-aaa403eb99f0	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.read	2026-09-30 11:07:46.735778+02
2b5f1753-5853-4619-9c77-77b69db2f504	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.create	2026-09-30 11:07:46.735778+02
f19cbbee-e240-4a94-82c4-2258d9fd1e27	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.edit	2026-09-30 11:07:46.735778+02
a2ca54ae-3146-4b4b-b949-152a37f37b6c	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.delete	2026-09-30 11:07:46.735778+02
95a00e00-39c1-41de-9d25-c43fec3fb32e	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.approve	2026-09-30 11:07:46.735778+02
fa90afab-fc80-409a-95f0-e5cadbda6759	6358e26c-9736-41ba-94b7-77450cb3477b	supplier-statement.print	2026-09-30 11:07:46.735778+02
f12b57e6-af0c-429f-9f9d-7916f3c715d6	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.read	2026-09-30 11:07:46.735778+02
83c37dc8-7fc9-42dd-a1d0-0151cd706692	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.create	2026-09-30 11:07:46.735778+02
35508686-9768-439c-9462-cc60ab4cc478	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.edit	2026-09-30 11:07:46.735778+02
c1159f6b-9851-4273-a885-8c9ed56a1f10	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.delete	2026-09-30 11:07:46.735778+02
232c39e9-b405-483c-87ac-aed25917fffa	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.approve	2026-09-30 11:07:46.735778+02
d343f789-13c9-4dea-844d-5bca75a453da	6358e26c-9736-41ba-94b7-77450cb3477b	customer-statement.print	2026-09-30 11:07:46.735778+02
4639f83f-0ff1-4b5d-8b86-10ba3f98bec7	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.read	2026-09-30 11:07:46.735778+02
01564ac6-887a-44d5-a04b-98f16cd4dd21	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.create	2026-09-30 11:07:46.735778+02
9f1cd8ee-2ba5-479a-aaea-099a53f49d87	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.edit	2026-09-30 11:07:46.735778+02
53c2a02e-a579-4bf6-9a18-4d1541e5c2b6	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.delete	2026-09-30 11:07:46.735778+02
3d514d53-c39f-4db8-8f7d-3b85fe24572a	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.approve	2026-09-30 11:07:46.735778+02
4abf4c41-27c5-4fc8-8471-8cf1987b53b9	6358e26c-9736-41ba-94b7-77450cb3477b	labour-attendance-report.print	2026-09-30 11:07:46.735778+02
fd923d70-0d17-401d-9056-baa748fb1eaa	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.read	2026-09-30 11:07:46.735778+02
34881ee4-2198-49bb-bc7f-029cd1d9a3eb	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.create	2026-09-30 11:07:46.735778+02
863628e3-e7d6-48cc-b748-0fa589a638ce	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.edit	2026-09-30 11:07:46.735778+02
86bed4d4-01d9-48cc-b97e-c33ab7c70250	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.delete	2026-09-30 11:07:46.735778+02
97ba5953-9958-41ef-b0e5-be3b3134e596	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.approve	2026-09-30 11:07:46.735778+02
edc35ee4-aafe-4d5f-a1b2-5cb3a2ae7d1d	6358e26c-9736-41ba-94b7-77450cb3477b	pending-dispatch.print	2026-09-30 11:07:46.735778+02
5c2151e0-5602-4d56-a096-36f0fba5e2e0	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.read	2026-09-30 11:07:46.735778+02
22732002-092f-4ad7-b374-fa6f3e215ff4	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.create	2026-09-30 11:07:46.735778+02
d40c5020-5f28-4cbe-8005-61c305eec600	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.edit	2026-09-30 11:07:46.735778+02
06f177d9-f3ab-4b18-83ed-87534497d251	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.delete	2026-09-30 11:07:46.735778+02
3d1ffffd-a869-4a25-b4fa-27bc4deeee9c	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.approve	2026-09-30 11:07:46.735778+02
c879d213-d935-46b1-bb5c-46adcb3ecc8c	6358e26c-9736-41ba-94b7-77450cb3477b	profit-loss.print	2026-09-30 11:07:46.735778+02
4bd984a6-414e-4bd4-86f0-1fae2bcd7c0e	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.read	2026-09-30 11:07:46.735778+02
12dddf76-39dc-4be7-8327-eb94e1195bf6	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.create	2026-09-30 11:07:46.735778+02
630d5179-cfd3-4a6a-b86a-44044cd2185e	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.edit	2026-09-30 11:07:46.735778+02
bc9bb40b-4bfc-457f-bca1-d50fa20eff59	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.delete	2026-09-30 11:07:46.735778+02
fb7f2831-f0cb-4db0-a441-a8ac1153caa0	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.approve	2026-09-30 11:07:46.735778+02
3bb3a90d-e63b-49f7-92d5-84f751e59050	6358e26c-9736-41ba-94b7-77450cb3477b	outstanding.print	2026-09-30 11:07:46.735778+02
\.


--
-- TOC entry 4183 (class 0 OID 83110)
-- Dependencies: 252
-- Data for Name: warehouses; Type: TABLE DATA; Schema: public; Owner: postgres
--

COPY public.warehouses (id, code, name, address, manager, contact_number, status, created_at, organization_id) FROM stdin;
\.


--
-- TOC entry 4196 (class 0 OID 0)
-- Dependencies: 235
-- Name: organization_code_seq; Type: SEQUENCE SET; Schema: public; Owner: postgres
--

SELECT pg_catalog.setval('public.organization_code_seq', 1, false);


--
-- TOC entry 3729 (class 2606 OID 83121)
-- Name: app_users app_users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT app_users_pkey PRIMARY KEY (id);


--
-- TOC entry 3733 (class 2606 OID 83123)
-- Name: bag_purchase_lines bag_purchase_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchase_lines
    ADD CONSTRAINT bag_purchase_lines_pkey PRIMARY KEY (id);


--
-- TOC entry 3736 (class 2606 OID 83125)
-- Name: bag_purchases bag_purchases_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchases
    ADD CONSTRAINT bag_purchases_pkey PRIMARY KEY (id);


--
-- TOC entry 3738 (class 2606 OID 83127)
-- Name: bag_purchases bag_purchases_purchase_no_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchases
    ADD CONSTRAINT bag_purchases_purchase_no_key UNIQUE (purchase_no);


--
-- TOC entry 3744 (class 2606 OID 83129)
-- Name: branches branches_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT branches_pkey PRIMARY KEY (id);


--
-- TOC entry 3942 (class 2606 OID 87034)
-- Name: cash_bank_expenses cash_bank_expenses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cash_bank_expenses
    ADD CONSTRAINT cash_bank_expenses_pkey PRIMARY KEY (id);


--
-- TOC entry 3747 (class 2606 OID 83131)
-- Name: customer_receipts customer_receipts_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_receipts
    ADD CONSTRAINT customer_receipts_pkey PRIMARY KEY (id);


--
-- TOC entry 3749 (class 2606 OID 83133)
-- Name: customer_receipts customer_receipts_receipt_no_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_receipts
    ADD CONSTRAINT customer_receipts_receipt_no_key UNIQUE (receipt_no);


--
-- TOC entry 3755 (class 2606 OID 83135)
-- Name: customers customers_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_code_key UNIQUE (code);


--
-- TOC entry 3757 (class 2606 OID 83137)
-- Name: customers customers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_pkey PRIMARY KEY (id);


--
-- TOC entry 3765 (class 2606 OID 83139)
-- Name: direct_sale_gunny_bags direct_sale_gunny_bags_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_gunny_bags
    ADD CONSTRAINT direct_sale_gunny_bags_pkey PRIMARY KEY (id);


--
-- TOC entry 3767 (class 2606 OID 83141)
-- Name: direct_sale_items direct_sale_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_items
    ADD CONSTRAINT direct_sale_items_pkey PRIMARY KEY (id);


--
-- TOC entry 3770 (class 2606 OID 83143)
-- Name: direct_sales direct_sales_invoice_no_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sales
    ADD CONSTRAINT direct_sales_invoice_no_key UNIQUE (invoice_no);


--
-- TOC entry 3772 (class 2606 OID 83145)
-- Name: direct_sales direct_sales_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sales
    ADD CONSTRAINT direct_sales_pkey PRIMARY KEY (id);


--
-- TOC entry 3778 (class 2606 OID 83147)
-- Name: gunny_bag_bharthi_types gunny_bag_bharthi_types_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_bharthi_types
    ADD CONSTRAINT gunny_bag_bharthi_types_pkey PRIMARY KEY (id);


--
-- TOC entry 3931 (class 2606 OID 84029)
-- Name: gunny_bag_branch_stock gunny_bag_branch_stock_gunny_bag_id_branch_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_branch_stock
    ADD CONSTRAINT gunny_bag_branch_stock_gunny_bag_id_branch_id_key UNIQUE (gunny_bag_id, branch_id);


--
-- TOC entry 3933 (class 2606 OID 84027)
-- Name: gunny_bag_branch_stock gunny_bag_branch_stock_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_branch_stock
    ADD CONSTRAINT gunny_bag_branch_stock_pkey PRIMARY KEY (id);


--
-- TOC entry 3784 (class 2606 OID 83149)
-- Name: gunny_bags gunny_bags_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bags
    ADD CONSTRAINT gunny_bags_code_key UNIQUE (code);


--
-- TOC entry 3786 (class 2606 OID 83151)
-- Name: gunny_bags gunny_bags_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bags
    ADD CONSTRAINT gunny_bags_pkey PRIMARY KEY (id);


--
-- TOC entry 3793 (class 2606 OID 83153)
-- Name: item_branch_stock item_branch_stock_organization_id_item_id_branch_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_branch_stock
    ADD CONSTRAINT item_branch_stock_organization_id_item_id_branch_id_key UNIQUE (organization_id, item_id, branch_id);


--
-- TOC entry 3795 (class 2606 OID 83155)
-- Name: item_branch_stock item_branch_stock_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_branch_stock
    ADD CONSTRAINT item_branch_stock_pkey PRIMARY KEY (id);


--
-- TOC entry 3951 (class 2606 OID 90570)
-- Name: item_stock_ledger item_stock_ledger_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_stock_ledger
    ADD CONSTRAINT item_stock_ledger_pkey PRIMARY KEY (id);


--
-- TOC entry 3801 (class 2606 OID 83159)
-- Name: items items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_pkey PRIMARY KEY (id);


--
-- TOC entry 3809 (class 2606 OID 83163)
-- Name: labour_attendance labour_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.labour_attendance
    ADD CONSTRAINT labour_attendance_pkey PRIMARY KEY (id);


--
-- TOC entry 3815 (class 2606 OID 83165)
-- Name: labours labours_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.labours
    ADD CONSTRAINT labours_pkey PRIMARY KEY (id);


--
-- TOC entry 3820 (class 2606 OID 83167)
-- Name: loading_dispatch loading_dispatch_dispatch_no_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch
    ADD CONSTRAINT loading_dispatch_dispatch_no_key UNIQUE (dispatch_no);


--
-- TOC entry 3937 (class 2606 OID 86954)
-- Name: loading_dispatch_entries loading_dispatch_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_entries
    ADD CONSTRAINT loading_dispatch_entries_pkey PRIMARY KEY (id);


--
-- TOC entry 3940 (class 2606 OID 86971)
-- Name: loading_dispatch_entry_lines loading_dispatch_entry_lines_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_entry_lines
    ADD CONSTRAINT loading_dispatch_entry_lines_pkey PRIMARY KEY (id);


--
-- TOC entry 3825 (class 2606 OID 83169)
-- Name: loading_dispatch_items loading_dispatch_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_items
    ADD CONSTRAINT loading_dispatch_items_pkey PRIMARY KEY (id);


--
-- TOC entry 3822 (class 2606 OID 83171)
-- Name: loading_dispatch loading_dispatch_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch
    ADD CONSTRAINT loading_dispatch_pkey PRIMARY KEY (id);


--
-- TOC entry 3948 (class 2606 OID 90529)
-- Name: mobile_labour_attendance mobile_labour_attendance_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mobile_labour_attendance
    ADD CONSTRAINT mobile_labour_attendance_pkey PRIMARY KEY (id);


--
-- TOC entry 3828 (class 2606 OID 83173)
-- Name: organization_details organization_details_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_details
    ADD CONSTRAINT organization_details_pkey PRIMARY KEY (id);


--
-- TOC entry 3833 (class 2606 OID 83175)
-- Name: organization_documents organization_documents_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_documents
    ADD CONSTRAINT organization_documents_pkey PRIMARY KEY (id);


--
-- TOC entry 3842 (class 2606 OID 83177)
-- Name: organization_users organization_users_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_users
    ADD CONSTRAINT organization_users_pkey PRIMARY KEY (id);


--
-- TOC entry 3844 (class 2606 OID 83179)
-- Name: organization_users organization_users_unique_username; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_users
    ADD CONSTRAINT organization_users_unique_username UNIQUE (username);


--
-- TOC entry 3852 (class 2606 OID 83181)
-- Name: organizations organizations_organization_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_organization_code_key UNIQUE (organization_code);


--
-- TOC entry 3854 (class 2606 OID 83183)
-- Name: organizations organizations_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organizations
    ADD CONSTRAINT organizations_pkey PRIMARY KEY (id);


--
-- TOC entry 3858 (class 2606 OID 83185)
-- Name: purchase_invoice_items purchase_invoice_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoice_items
    ADD CONSTRAINT purchase_invoice_items_pkey PRIMARY KEY (id);


--
-- TOC entry 3862 (class 2606 OID 83187)
-- Name: purchase_invoices purchase_invoices_invoice_no_organization_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoices
    ADD CONSTRAINT purchase_invoices_invoice_no_organization_id_key UNIQUE (invoice_no, organization_id);


--
-- TOC entry 3864 (class 2606 OID 83189)
-- Name: purchase_invoices purchase_invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoices
    ADD CONSTRAINT purchase_invoices_pkey PRIMARY KEY (id);


--
-- TOC entry 3867 (class 2606 OID 83191)
-- Name: purchase_order_items purchase_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_pkey PRIMARY KEY (id);


--
-- TOC entry 3871 (class 2606 OID 83193)
-- Name: purchase_orders purchase_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_pkey PRIMARY KEY (id);


--
-- TOC entry 3873 (class 2606 OID 83195)
-- Name: purchase_orders purchase_orders_po_number_organization_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_po_number_organization_id_key UNIQUE (po_number, organization_id);


--
-- TOC entry 3876 (class 2606 OID 83197)
-- Name: role_permissions role_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);


--
-- TOC entry 3881 (class 2606 OID 83199)
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- TOC entry 3885 (class 2606 OID 83201)
-- Name: sales_order_items sales_order_items_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_order_items
    ADD CONSTRAINT sales_order_items_pkey PRIMARY KEY (id);


--
-- TOC entry 3889 (class 2606 OID 83203)
-- Name: sales_orders sales_orders_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_orders
    ADD CONSTRAINT sales_orders_pkey PRIMARY KEY (id);


--
-- TOC entry 3891 (class 2606 OID 83205)
-- Name: sales_orders sales_orders_so_number_organization_id_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_orders
    ADD CONSTRAINT sales_orders_so_number_organization_id_key UNIQUE (so_number, organization_id);


--
-- TOC entry 3898 (class 2606 OID 83207)
-- Name: supplier_payments supplier_payments_payment_number_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.supplier_payments
    ADD CONSTRAINT supplier_payments_payment_number_key UNIQUE (payment_number);


--
-- TOC entry 3900 (class 2606 OID 83209)
-- Name: supplier_payments supplier_payments_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.supplier_payments
    ADD CONSTRAINT supplier_payments_pkey PRIMARY KEY (id);


--
-- TOC entry 3907 (class 2606 OID 83211)
-- Name: suppliers suppliers_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_code_key UNIQUE (code);


--
-- TOC entry 3909 (class 2606 OID 83213)
-- Name: suppliers suppliers_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_pkey PRIMARY KEY (id);


--
-- TOC entry 3731 (class 2606 OID 83215)
-- Name: app_users uq_app_users_username; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.app_users
    ADD CONSTRAINT uq_app_users_username UNIQUE (username);


--
-- TOC entry 3782 (class 2606 OID 83217)
-- Name: gunny_bag_bharthi_types uq_gunny_bag_bharthi; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_bharthi_types
    ADD CONSTRAINT uq_gunny_bag_bharthi UNIQUE (gunny_bag_id, bharthi);


--
-- TOC entry 3830 (class 2606 OID 83219)
-- Name: organization_details uq_organization_details_organization; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_details
    ADD CONSTRAINT uq_organization_details_organization UNIQUE (organization_id);


--
-- TOC entry 3835 (class 2606 OID 83221)
-- Name: organization_documents uq_organization_document; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_documents
    ADD CONSTRAINT uq_organization_document UNIQUE (organization_id, doc_type);


--
-- TOC entry 3878 (class 2606 OID 83223)
-- Name: role_permissions uq_role_permission; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT uq_role_permission UNIQUE (role_id, permission_code);


--
-- TOC entry 3915 (class 2606 OID 83225)
-- Name: user_branches uq_user_branch; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT uq_user_branch UNIQUE (user_id, branch_id);


--
-- TOC entry 3920 (class 2606 OID 83227)
-- Name: user_permissions uq_user_permission; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT uq_user_permission UNIQUE (user_id, permission_code);


--
-- TOC entry 3917 (class 2606 OID 83229)
-- Name: user_branches user_branches_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT user_branches_pkey PRIMARY KEY (id);


--
-- TOC entry 3922 (class 2606 OID 83231)
-- Name: user_permissions user_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_pkey PRIMARY KEY (id);


--
-- TOC entry 3927 (class 2606 OID 83233)
-- Name: warehouses warehouses_code_key; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_code_key UNIQUE (code);


--
-- TOC entry 3929 (class 2606 OID 83235)
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (id);


--
-- TOC entry 3734 (class 1259 OID 83236)
-- Name: idx_bag_purchase_lines_purchase_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_bag_purchase_lines_purchase_id ON public.bag_purchase_lines USING btree (purchase_id);


--
-- TOC entry 3739 (class 1259 OID 83237)
-- Name: idx_bag_purchases_branch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_bag_purchases_branch ON public.bag_purchases USING btree (branch_id);


--
-- TOC entry 3740 (class 1259 OID 83238)
-- Name: idx_bag_purchases_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_bag_purchases_organization ON public.bag_purchases USING btree (organization_id);


--
-- TOC entry 3741 (class 1259 OID 83239)
-- Name: idx_bag_purchases_purchase_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_bag_purchases_purchase_no ON public.bag_purchases USING btree (purchase_no);


--
-- TOC entry 3742 (class 1259 OID 83240)
-- Name: idx_bag_purchases_supplier; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_bag_purchases_supplier ON public.bag_purchases USING btree (supplier_id);


--
-- TOC entry 3745 (class 1259 OID 83241)
-- Name: idx_branches_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_branches_organization ON public.branches USING btree (organization_id);


--
-- TOC entry 3943 (class 1259 OID 87046)
-- Name: idx_cash_bank_expenses_branch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cash_bank_expenses_branch ON public.cash_bank_expenses USING btree (organization_id, branch_id);


--
-- TOC entry 3944 (class 1259 OID 87045)
-- Name: idx_cash_bank_expenses_org_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_cash_bank_expenses_org_date ON public.cash_bank_expenses USING btree (organization_id, expense_date DESC, created_at DESC);


--
-- TOC entry 3750 (class 1259 OID 83242)
-- Name: idx_customer_receipts_customer_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customer_receipts_customer_id ON public.customer_receipts USING btree (customer_id);


--
-- TOC entry 3751 (class 1259 OID 83243)
-- Name: idx_customer_receipts_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customer_receipts_date ON public.customer_receipts USING btree (receipt_date);


--
-- TOC entry 3752 (class 1259 OID 84171)
-- Name: idx_customer_receipts_org_receipt_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_customer_receipts_org_receipt_no ON public.customer_receipts USING btree (organization_id, receipt_no) WHERE (organization_id IS NOT NULL);


--
-- TOC entry 3753 (class 1259 OID 83244)
-- Name: idx_customer_receipts_receipt_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customer_receipts_receipt_no ON public.customer_receipts USING btree (receipt_no);


--
-- TOC entry 3758 (class 1259 OID 83245)
-- Name: idx_customers_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customers_code ON public.customers USING btree (code);


--
-- TOC entry 3759 (class 1259 OID 83246)
-- Name: idx_customers_mobile; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customers_mobile ON public.customers USING btree (mobile);


--
-- TOC entry 3760 (class 1259 OID 83247)
-- Name: idx_customers_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customers_name ON public.customers USING btree (name);


--
-- TOC entry 3761 (class 1259 OID 83248)
-- Name: idx_customers_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customers_organization ON public.customers USING btree (organization_id);


--
-- TOC entry 3762 (class 1259 OID 83497)
-- Name: idx_customers_organization_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_customers_organization_code ON public.customers USING btree (organization_id, code);


--
-- TOC entry 3768 (class 1259 OID 83249)
-- Name: idx_direct_sale_items_direct_sale_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_direct_sale_items_direct_sale_id ON public.direct_sale_items USING btree (direct_sale_id);


--
-- TOC entry 3773 (class 1259 OID 86740)
-- Name: idx_direct_sales_approved_customer; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_direct_sales_approved_customer ON public.direct_sales USING btree (organization_id, customer_id, approved);


--
-- TOC entry 3774 (class 1259 OID 83250)
-- Name: idx_direct_sales_customer_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_direct_sales_customer_id ON public.direct_sales USING btree (customer_id);


--
-- TOC entry 3775 (class 1259 OID 83251)
-- Name: idx_direct_sales_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_direct_sales_date ON public.direct_sales USING btree (sale_date);


--
-- TOC entry 3776 (class 1259 OID 83252)
-- Name: idx_direct_sales_invoice_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_direct_sales_invoice_no ON public.direct_sales USING btree (invoice_no);


--
-- TOC entry 3779 (class 1259 OID 83253)
-- Name: idx_gunny_bag_bharthi_types_bharthi; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bag_bharthi_types_bharthi ON public.gunny_bag_bharthi_types USING btree (bharthi);


--
-- TOC entry 3780 (class 1259 OID 83254)
-- Name: idx_gunny_bag_bharthi_types_gunny_bag_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bag_bharthi_types_gunny_bag_id ON public.gunny_bag_bharthi_types USING btree (gunny_bag_id);


--
-- TOC entry 3934 (class 1259 OID 84045)
-- Name: idx_gunny_bag_branch_stock_bag; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bag_branch_stock_bag ON public.gunny_bag_branch_stock USING btree (gunny_bag_id);


--
-- TOC entry 3787 (class 1259 OID 83255)
-- Name: idx_gunny_bags_branch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bags_branch ON public.gunny_bags USING btree (branch_id);


--
-- TOC entry 3788 (class 1259 OID 83256)
-- Name: idx_gunny_bags_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bags_code ON public.gunny_bags USING btree (code);


--
-- TOC entry 3789 (class 1259 OID 83257)
-- Name: idx_gunny_bags_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bags_name ON public.gunny_bags USING btree (name);


--
-- TOC entry 3790 (class 1259 OID 83258)
-- Name: idx_gunny_bags_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_gunny_bags_organization ON public.gunny_bags USING btree (organization_id);


--
-- TOC entry 3791 (class 1259 OID 83259)
-- Name: idx_item_branch_stock_org_item; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_item_branch_stock_org_item ON public.item_branch_stock USING btree (organization_id, item_id);


--
-- TOC entry 3949 (class 1259 OID 90587)
-- Name: idx_item_stock_ledger_scope_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_item_stock_ledger_scope_date ON public.item_stock_ledger USING btree (organization_id, branch_id, item_id, transaction_date);


--
-- TOC entry 3796 (class 1259 OID 83260)
-- Name: idx_items_branch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_branch ON public.items USING btree (branch_id);


--
-- TOC entry 3797 (class 1259 OID 83261)
-- Name: idx_items_category; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_category ON public.items USING btree (category);


--
-- TOC entry 3798 (class 1259 OID 83262)
-- Name: idx_items_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_code ON public.items USING btree (code);


--
-- TOC entry 3799 (class 1259 OID 83263)
-- Name: idx_items_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_items_organization ON public.items USING btree (organization_id);


--
-- TOC entry 3804 (class 1259 OID 83264)
-- Name: idx_labour_attendance_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labour_attendance_date ON public.labour_attendance USING btree (attendance_date);


--
-- TOC entry 3805 (class 1259 OID 83265)
-- Name: idx_labour_attendance_labour_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labour_attendance_labour_id ON public.labour_attendance USING btree (labour_id);


--
-- TOC entry 3806 (class 1259 OID 86940)
-- Name: idx_labour_attendance_payment_group; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labour_attendance_payment_group ON public.labour_attendance USING btree (payment_group_id);


--
-- TOC entry 3807 (class 1259 OID 83266)
-- Name: idx_labour_attendance_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labour_attendance_status ON public.labour_attendance USING btree (status);


--
-- TOC entry 3810 (class 1259 OID 83267)
-- Name: idx_labours_contact; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labours_contact ON public.labours USING btree (contact_number);


--
-- TOC entry 3811 (class 1259 OID 83268)
-- Name: idx_labours_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labours_name ON public.labours USING btree (labour_name);


--
-- TOC entry 3812 (class 1259 OID 83269)
-- Name: idx_labours_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labours_organization ON public.labours USING btree (organization_id);


--
-- TOC entry 3813 (class 1259 OID 83270)
-- Name: idx_labours_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_labours_status ON public.labours USING btree (status);


--
-- TOC entry 3816 (class 1259 OID 83271)
-- Name: idx_loading_dispatch_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_date ON public.loading_dispatch USING btree (dispatch_date);


--
-- TOC entry 3935 (class 1259 OID 86977)
-- Name: idx_loading_dispatch_entries_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_entries_org ON public.loading_dispatch_entries USING btree (organization_id);


--
-- TOC entry 3938 (class 1259 OID 86978)
-- Name: idx_loading_dispatch_entry_lines_dispatch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_entry_lines_dispatch ON public.loading_dispatch_entry_lines USING btree (dispatch_id);


--
-- TOC entry 3823 (class 1259 OID 83272)
-- Name: idx_loading_dispatch_items_dispatch_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_items_dispatch_id ON public.loading_dispatch_items USING btree (loading_dispatch_id);


--
-- TOC entry 3817 (class 1259 OID 83273)
-- Name: idx_loading_dispatch_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_no ON public.loading_dispatch USING btree (dispatch_no);


--
-- TOC entry 3818 (class 1259 OID 83274)
-- Name: idx_loading_dispatch_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_loading_dispatch_status ON public.loading_dispatch USING btree (status);


--
-- TOC entry 3945 (class 1259 OID 90545)
-- Name: idx_mobile_labour_attendance_scope; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mobile_labour_attendance_scope ON public.mobile_labour_attendance USING btree (organization_id, branch_id, attendance_date);


--
-- TOC entry 3946 (class 1259 OID 90546)
-- Name: idx_mobile_labour_attendance_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_mobile_labour_attendance_user ON public.mobile_labour_attendance USING btree (user_id, attendance_date);


--
-- TOC entry 3836 (class 1259 OID 83275)
-- Name: idx_one_primary_user_per_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_one_primary_user_per_org ON public.organization_users USING btree (organization_id) WHERE (is_primary_user = true);


--
-- TOC entry 3826 (class 1259 OID 83276)
-- Name: idx_organization_details_gst; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_details_gst ON public.organization_details USING btree (gst_no);


--
-- TOC entry 3831 (class 1259 OID 83277)
-- Name: idx_organization_documents_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_documents_org ON public.organization_documents USING btree (organization_id);


--
-- TOC entry 3837 (class 1259 OID 83501)
-- Name: idx_organization_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_users_email ON public.organization_users USING btree (lower((email)::text));


--
-- TOC entry 3838 (class 1259 OID 83278)
-- Name: idx_organization_users_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_users_org ON public.organization_users USING btree (organization_id);


--
-- TOC entry 3839 (class 1259 OID 83279)
-- Name: idx_organization_users_org_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_users_org_status ON public.organization_users USING btree (organization_id, status);


--
-- TOC entry 3840 (class 1259 OID 83280)
-- Name: idx_organization_users_username; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organization_users_username ON public.organization_users USING btree (lower((username)::text));


--
-- TOC entry 3846 (class 1259 OID 83281)
-- Name: idx_organizations_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organizations_code ON public.organizations USING btree (organization_code);


--
-- TOC entry 3847 (class 1259 OID 83282)
-- Name: idx_organizations_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organizations_email ON public.organizations USING btree (lower((email)::text));


--
-- TOC entry 3848 (class 1259 OID 83283)
-- Name: idx_organizations_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organizations_name ON public.organizations USING btree (organization_name);


--
-- TOC entry 3849 (class 1259 OID 83284)
-- Name: idx_organizations_registration_no; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organizations_registration_no ON public.organizations USING btree (registration_no);


--
-- TOC entry 3850 (class 1259 OID 83285)
-- Name: idx_organizations_status; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_organizations_status ON public.organizations USING btree (status);


--
-- TOC entry 3856 (class 1259 OID 83286)
-- Name: idx_pi_items_invoice; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_pi_items_invoice ON public.purchase_invoice_items USING btree (purchase_invoice_id);


--
-- TOC entry 3865 (class 1259 OID 83287)
-- Name: idx_po_items_order; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_po_items_order ON public.purchase_order_items USING btree (purchase_order_id);


--
-- TOC entry 3859 (class 1259 OID 83288)
-- Name: idx_purchase_invoices_number; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_purchase_invoices_number ON public.purchase_invoices USING btree (invoice_no);


--
-- TOC entry 3860 (class 1259 OID 83289)
-- Name: idx_purchase_invoices_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_purchase_invoices_org ON public.purchase_invoices USING btree (organization_id);


--
-- TOC entry 3868 (class 1259 OID 83290)
-- Name: idx_purchase_orders_number; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_purchase_orders_number ON public.purchase_orders USING btree (po_number);


--
-- TOC entry 3869 (class 1259 OID 83291)
-- Name: idx_purchase_orders_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_purchase_orders_org ON public.purchase_orders USING btree (organization_id);


--
-- TOC entry 3874 (class 1259 OID 83292)
-- Name: idx_role_permissions_role; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_role_permissions_role ON public.role_permissions USING btree (role_id);


--
-- TOC entry 3879 (class 1259 OID 83293)
-- Name: idx_roles_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_roles_organization ON public.roles USING btree (organization_id);


--
-- TOC entry 3886 (class 1259 OID 83294)
-- Name: idx_sales_orders_number; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_orders_number ON public.sales_orders USING btree (so_number);


--
-- TOC entry 3887 (class 1259 OID 83295)
-- Name: idx_sales_orders_org; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_sales_orders_org ON public.sales_orders USING btree (organization_id);


--
-- TOC entry 3883 (class 1259 OID 83296)
-- Name: idx_so_items_order; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_so_items_order ON public.sales_order_items USING btree (sales_order_id);


--
-- TOC entry 3892 (class 1259 OID 83297)
-- Name: idx_supplier_payments_date; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_supplier_payments_date ON public.supplier_payments USING btree (payment_date);


--
-- TOC entry 3893 (class 1259 OID 83298)
-- Name: idx_supplier_payments_invoice_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_supplier_payments_invoice_id ON public.supplier_payments USING btree (purchase_invoice_id);


--
-- TOC entry 3894 (class 1259 OID 86775)
-- Name: idx_supplier_payments_org_number; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_supplier_payments_org_number ON public.supplier_payments USING btree (organization_id, payment_number) WHERE (organization_id IS NOT NULL);


--
-- TOC entry 3895 (class 1259 OID 86745)
-- Name: idx_supplier_payments_organization_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_supplier_payments_organization_id ON public.supplier_payments USING btree (organization_id);


--
-- TOC entry 3896 (class 1259 OID 83299)
-- Name: idx_supplier_payments_supplier_id; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_supplier_payments_supplier_id ON public.supplier_payments USING btree (supplier_id);


--
-- TOC entry 3901 (class 1259 OID 83300)
-- Name: idx_suppliers_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_suppliers_code ON public.suppliers USING btree (code);


--
-- TOC entry 3902 (class 1259 OID 83301)
-- Name: idx_suppliers_name; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_suppliers_name ON public.suppliers USING btree (name);


--
-- TOC entry 3903 (class 1259 OID 83302)
-- Name: idx_suppliers_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_suppliers_organization ON public.suppliers USING btree (organization_id);


--
-- TOC entry 3904 (class 1259 OID 83498)
-- Name: idx_suppliers_organization_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_suppliers_organization_code ON public.suppliers USING btree (organization_id, code);


--
-- TOC entry 3905 (class 1259 OID 83303)
-- Name: idx_suppliers_state; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_suppliers_state ON public.suppliers USING btree (state);


--
-- TOC entry 3911 (class 1259 OID 83304)
-- Name: idx_user_branches_branch; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_branches_branch ON public.user_branches USING btree (branch_id);


--
-- TOC entry 3912 (class 1259 OID 83305)
-- Name: idx_user_branches_one_default; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX idx_user_branches_one_default ON public.user_branches USING btree (user_id) WHERE (is_default = true);


--
-- TOC entry 3913 (class 1259 OID 83306)
-- Name: idx_user_branches_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_branches_user ON public.user_branches USING btree (user_id);


--
-- TOC entry 3918 (class 1259 OID 83307)
-- Name: idx_user_permissions_user; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_user_permissions_user ON public.user_permissions USING btree (user_id);


--
-- TOC entry 3923 (class 1259 OID 83308)
-- Name: idx_warehouses_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_warehouses_code ON public.warehouses USING btree (code);


--
-- TOC entry 3924 (class 1259 OID 83309)
-- Name: idx_warehouses_manager; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_warehouses_manager ON public.warehouses USING btree (manager);


--
-- TOC entry 3925 (class 1259 OID 83310)
-- Name: idx_warehouses_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE INDEX idx_warehouses_organization ON public.warehouses USING btree (organization_id);


--
-- TOC entry 3763 (class 1259 OID 83499)
-- Name: uq_customers_organization_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_customers_organization_code ON public.customers USING btree (organization_id, code) WHERE (organization_id IS NOT NULL);


--
-- TOC entry 3952 (class 1259 OID 90586)
-- Name: uq_item_stock_ledger_source_item_type; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_item_stock_ledger_source_item_type ON public.item_stock_ledger USING btree (source_id, item_id, stock_type);


--
-- TOC entry 3802 (class 1259 OID 90709)
-- Name: uq_items_global_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_items_global_code ON public.items USING btree (code) WHERE (organization_id IS NULL);


--
-- TOC entry 3803 (class 1259 OID 90708)
-- Name: uq_items_organization_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_items_organization_code ON public.items USING btree (organization_id, code) WHERE (organization_id IS NOT NULL);


--
-- TOC entry 3845 (class 1259 OID 83502)
-- Name: uq_organization_users_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_organization_users_email ON public.organization_users USING btree (lower((email)::text)) WHERE (email IS NOT NULL);


--
-- TOC entry 3855 (class 1259 OID 83503)
-- Name: uq_organizations_email; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_organizations_email ON public.organizations USING btree (lower((email)::text));


--
-- TOC entry 3882 (class 1259 OID 83496)
-- Name: uq_owner_role_per_organization; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_owner_role_per_organization ON public.roles USING btree (organization_id) WHERE ((is_system_role = true) AND ((role_name)::text = 'OWNER'::text));


--
-- TOC entry 3910 (class 1259 OID 83500)
-- Name: uq_suppliers_organization_code; Type: INDEX; Schema: public; Owner: postgres
--

CREATE UNIQUE INDEX uq_suppliers_organization_code ON public.suppliers USING btree (organization_id, code) WHERE (organization_id IS NOT NULL);


--
-- TOC entry 3953 (class 2606 OID 83311)
-- Name: bag_purchase_lines bag_purchase_lines_purchase_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchase_lines
    ADD CONSTRAINT bag_purchase_lines_purchase_id_fkey FOREIGN KEY (purchase_id) REFERENCES public.bag_purchases(id) ON DELETE CASCADE;


--
-- TOC entry 3954 (class 2606 OID 83316)
-- Name: bag_purchases bag_purchases_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchases
    ADD CONSTRAINT bag_purchases_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- TOC entry 3955 (class 2606 OID 83321)
-- Name: bag_purchases bag_purchases_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.bag_purchases
    ADD CONSTRAINT bag_purchases_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3996 (class 2606 OID 87040)
-- Name: cash_bank_expenses cash_bank_expenses_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cash_bank_expenses
    ADD CONSTRAINT cash_bank_expenses_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- TOC entry 3997 (class 2606 OID 87035)
-- Name: cash_bank_expenses cash_bank_expenses_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.cash_bank_expenses
    ADD CONSTRAINT cash_bank_expenses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3957 (class 2606 OID 84166)
-- Name: customer_receipts customer_receipts_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customer_receipts
    ADD CONSTRAINT customer_receipts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3958 (class 2606 OID 83326)
-- Name: customers customers_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.customers
    ADD CONSTRAINT customers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3959 (class 2606 OID 83331)
-- Name: direct_sale_gunny_bags direct_sale_gunny_bags_bharthi_type_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_gunny_bags
    ADD CONSTRAINT direct_sale_gunny_bags_bharthi_type_id_fkey FOREIGN KEY (bharthi_type_id) REFERENCES public.gunny_bag_bharthi_types(id);


--
-- TOC entry 3960 (class 2606 OID 83336)
-- Name: direct_sale_gunny_bags direct_sale_gunny_bags_direct_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_gunny_bags
    ADD CONSTRAINT direct_sale_gunny_bags_direct_sale_id_fkey FOREIGN KEY (direct_sale_id) REFERENCES public.direct_sales(id) ON DELETE CASCADE;


--
-- TOC entry 3961 (class 2606 OID 83341)
-- Name: direct_sale_gunny_bags direct_sale_gunny_bags_gunny_bag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_gunny_bags
    ADD CONSTRAINT direct_sale_gunny_bags_gunny_bag_id_fkey FOREIGN KEY (gunny_bag_id) REFERENCES public.gunny_bags(id);


--
-- TOC entry 3962 (class 2606 OID 83346)
-- Name: direct_sale_items direct_sale_items_direct_sale_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.direct_sale_items
    ADD CONSTRAINT direct_sale_items_direct_sale_id_fkey FOREIGN KEY (direct_sale_id) REFERENCES public.direct_sales(id) ON DELETE CASCADE;


--
-- TOC entry 3956 (class 2606 OID 83351)
-- Name: branches fk_branches_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.branches
    ADD CONSTRAINT fk_branches_organization FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3963 (class 2606 OID 83356)
-- Name: gunny_bag_bharthi_types fk_gunny_bag_bharthi_types_gunny_bag; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_bharthi_types
    ADD CONSTRAINT fk_gunny_bag_bharthi_types_gunny_bag FOREIGN KEY (gunny_bag_id) REFERENCES public.gunny_bags(id) ON DELETE CASCADE;


--
-- TOC entry 3974 (class 2606 OID 83361)
-- Name: organization_details fk_organization_details_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_details
    ADD CONSTRAINT fk_organization_details_organization FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3975 (class 2606 OID 83366)
-- Name: organization_documents fk_organization_documents_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_documents
    ADD CONSTRAINT fk_organization_documents_organization FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3976 (class 2606 OID 83371)
-- Name: organization_users fk_organization_users_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.organization_users
    ADD CONSTRAINT fk_organization_users_organization FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3982 (class 2606 OID 83376)
-- Name: role_permissions fk_role_permissions_role; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES public.roles(id) ON DELETE CASCADE;


--
-- TOC entry 3983 (class 2606 OID 83381)
-- Name: roles fk_roles_organization; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT fk_roles_organization FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3987 (class 2606 OID 83386)
-- Name: user_branches fk_user_branches_branch; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT fk_user_branches_branch FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;


--
-- TOC entry 3988 (class 2606 OID 83391)
-- Name: user_branches fk_user_branches_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_branches
    ADD CONSTRAINT fk_user_branches_user FOREIGN KEY (user_id) REFERENCES public.organization_users(id) ON DELETE CASCADE;


--
-- TOC entry 3989 (class 2606 OID 83396)
-- Name: user_permissions fk_user_permissions_user; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT fk_user_permissions_user FOREIGN KEY (user_id) REFERENCES public.organization_users(id) ON DELETE CASCADE;


--
-- TOC entry 3991 (class 2606 OID 84040)
-- Name: gunny_bag_branch_stock gunny_bag_branch_stock_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_branch_stock
    ADD CONSTRAINT gunny_bag_branch_stock_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;


--
-- TOC entry 3992 (class 2606 OID 84035)
-- Name: gunny_bag_branch_stock gunny_bag_branch_stock_gunny_bag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_branch_stock
    ADD CONSTRAINT gunny_bag_branch_stock_gunny_bag_id_fkey FOREIGN KEY (gunny_bag_id) REFERENCES public.gunny_bags(id) ON DELETE CASCADE;


--
-- TOC entry 3993 (class 2606 OID 84030)
-- Name: gunny_bag_branch_stock gunny_bag_branch_stock_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bag_branch_stock
    ADD CONSTRAINT gunny_bag_branch_stock_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3964 (class 2606 OID 83401)
-- Name: gunny_bags gunny_bags_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bags
    ADD CONSTRAINT gunny_bags_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- TOC entry 3965 (class 2606 OID 83406)
-- Name: gunny_bags gunny_bags_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.gunny_bags
    ADD CONSTRAINT gunny_bags_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3966 (class 2606 OID 83411)
-- Name: item_branch_stock item_branch_stock_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_branch_stock
    ADD CONSTRAINT item_branch_stock_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;


--
-- TOC entry 3967 (class 2606 OID 83416)
-- Name: item_branch_stock item_branch_stock_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_branch_stock
    ADD CONSTRAINT item_branch_stock_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE CASCADE;


--
-- TOC entry 3968 (class 2606 OID 83421)
-- Name: item_branch_stock item_branch_stock_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_branch_stock
    ADD CONSTRAINT item_branch_stock_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 4001 (class 2606 OID 90576)
-- Name: item_stock_ledger item_stock_ledger_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_stock_ledger
    ADD CONSTRAINT item_stock_ledger_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE CASCADE;


--
-- TOC entry 4002 (class 2606 OID 90581)
-- Name: item_stock_ledger item_stock_ledger_item_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_stock_ledger
    ADD CONSTRAINT item_stock_ledger_item_id_fkey FOREIGN KEY (item_id) REFERENCES public.items(id) ON DELETE CASCADE;


--
-- TOC entry 4003 (class 2606 OID 90571)
-- Name: item_stock_ledger item_stock_ledger_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.item_stock_ledger
    ADD CONSTRAINT item_stock_ledger_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3969 (class 2606 OID 83426)
-- Name: items items_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE SET NULL;


--
-- TOC entry 3970 (class 2606 OID 83431)
-- Name: items items_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.items
    ADD CONSTRAINT items_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3971 (class 2606 OID 86990)
-- Name: labour_attendance labour_attendance_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.labour_attendance
    ADD CONSTRAINT labour_attendance_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3972 (class 2606 OID 83436)
-- Name: labours labours_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.labours
    ADD CONSTRAINT labours_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3994 (class 2606 OID 86955)
-- Name: loading_dispatch_entries loading_dispatch_entries_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_entries
    ADD CONSTRAINT loading_dispatch_entries_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3995 (class 2606 OID 86972)
-- Name: loading_dispatch_entry_lines loading_dispatch_entry_lines_dispatch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_entry_lines
    ADD CONSTRAINT loading_dispatch_entry_lines_dispatch_id_fkey FOREIGN KEY (dispatch_id) REFERENCES public.loading_dispatch_entries(id) ON DELETE CASCADE;


--
-- TOC entry 3973 (class 2606 OID 83441)
-- Name: loading_dispatch_items loading_dispatch_items_loading_dispatch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.loading_dispatch_items
    ADD CONSTRAINT loading_dispatch_items_loading_dispatch_id_fkey FOREIGN KEY (loading_dispatch_id) REFERENCES public.loading_dispatch(id) ON DELETE CASCADE;


--
-- TOC entry 3998 (class 2606 OID 90540)
-- Name: mobile_labour_attendance mobile_labour_attendance_branch_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mobile_labour_attendance
    ADD CONSTRAINT mobile_labour_attendance_branch_id_fkey FOREIGN KEY (branch_id) REFERENCES public.branches(id) ON DELETE RESTRICT;


--
-- TOC entry 3999 (class 2606 OID 90535)
-- Name: mobile_labour_attendance mobile_labour_attendance_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mobile_labour_attendance
    ADD CONSTRAINT mobile_labour_attendance_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 4000 (class 2606 OID 90530)
-- Name: mobile_labour_attendance mobile_labour_attendance_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.mobile_labour_attendance
    ADD CONSTRAINT mobile_labour_attendance_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.organization_users(id) ON DELETE RESTRICT;


--
-- TOC entry 3977 (class 2606 OID 83446)
-- Name: purchase_invoice_items purchase_invoice_items_purchase_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoice_items
    ADD CONSTRAINT purchase_invoice_items_purchase_invoice_id_fkey FOREIGN KEY (purchase_invoice_id) REFERENCES public.purchase_invoices(id) ON DELETE CASCADE;


--
-- TOC entry 3978 (class 2606 OID 83451)
-- Name: purchase_invoices purchase_invoices_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoices
    ADD CONSTRAINT purchase_invoices_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3979 (class 2606 OID 83456)
-- Name: purchase_invoices purchase_invoices_purchase_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_invoices
    ADD CONSTRAINT purchase_invoices_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE SET NULL;


--
-- TOC entry 3980 (class 2606 OID 83461)
-- Name: purchase_order_items purchase_order_items_purchase_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_order_items
    ADD CONSTRAINT purchase_order_items_purchase_order_id_fkey FOREIGN KEY (purchase_order_id) REFERENCES public.purchase_orders(id) ON DELETE CASCADE;


--
-- TOC entry 3981 (class 2606 OID 83466)
-- Name: purchase_orders purchase_orders_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.purchase_orders
    ADD CONSTRAINT purchase_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3984 (class 2606 OID 83471)
-- Name: sales_order_items sales_order_items_sales_order_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_order_items
    ADD CONSTRAINT sales_order_items_sales_order_id_fkey FOREIGN KEY (sales_order_id) REFERENCES public.sales_orders(id) ON DELETE CASCADE;


--
-- TOC entry 3985 (class 2606 OID 83476)
-- Name: sales_orders sales_orders_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.sales_orders
    ADD CONSTRAINT sales_orders_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3986 (class 2606 OID 83481)
-- Name: suppliers suppliers_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.suppliers
    ADD CONSTRAINT suppliers_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


--
-- TOC entry 3990 (class 2606 OID 83486)
-- Name: warehouses warehouses_organization_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: postgres
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.organizations(id) ON DELETE CASCADE;


-- Completed on 2026-10-03 18:38:00 CEST

--
-- PostgreSQL database dump complete
--

\unrestrict EeDat1GqIwSM6OQYB9sVNab379h3NLriGXfl7GO2jTYie1qEbVroxGLLDqvoSUZ

