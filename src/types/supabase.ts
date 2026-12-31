export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      // Admin -> Website access (20261211163648_site_access.sql). Admins only;
      // src/proxy.ts asks through site_access_check().
      site_access: {
        Row: { id: boolean; uk_ireland_only: boolean; updated_at: string }
        Insert: { id?: boolean; uk_ireland_only?: boolean; updated_at?: string }
        Update: { id?: boolean; uk_ireland_only?: boolean; updated_at?: string }
        Relationships: []
      }
      // Written only by verify_order() (20261231140000_run28_order_verifications.sql).
      delivery_fee_changes: {
        Row: { id: number; changed_at: string; changed_by: string | null; before: Json | null; after: Json | null }
        Insert: { id?: never; changed_at?: string; changed_by?: string | null; before?: Json | null; after?: Json | null }
        Update: { id?: never; changed_at?: string; changed_by?: string | null; before?: Json | null; after?: Json | null }
        Relationships: []
      }
      order_verifications: {
        Row: { order_id: string; verified_at: string; verified_by: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      allowed_devices: {
        Row: { id: string; code: string; name: string; created_at: string }
        Insert: { id?: string; code: string; name: string; created_at?: string }
        Update: { id?: string; code?: string; name?: string; created_at?: string }
        Relationships: []
      }
      addon_groups: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          only_when: Json
          selection: string
          slug: string
          sort: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          only_when?: Json
          selection?: string
          slug: string
          sort?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          only_when?: Json
          selection?: string
          slug?: string
          sort?: number
        }
        Relationships: []
      }
      addons: {
        Row: {
          created_at: string
          description: string | null
          group_id: string
          id: string
          is_active: boolean
          name: string
          price: number
          slug: string
          sort: number
        }
        Insert: {
          created_at?: string
          description?: string | null
          group_id: string
          id?: string
          is_active?: boolean
          name: string
          price: number
          slug: string
          sort?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          group_id?: string
          id?: string
          is_active?: boolean
          name?: string
          price?: number
          slug?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "addons_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "addon_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      product_addon_groups: {
        Row: {
          group_id: string
          product_id: string
          sort: number
        }
        Insert: {
          group_id: string
          product_id: string
          sort?: number
        }
        Update: {
          group_id?: string
          product_id?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_addon_groups_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "addon_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_addon_groups_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      admins: {
        Row: {
          claimed_at: string | null
          created_at: string | null
          email: string
          id: string | null
          is_active: boolean
          name: string | null
        }
        Insert: {
          claimed_at?: string | null
          created_at?: string | null
          email: string
          id?: string | null
          is_active?: boolean
          name?: string | null
        }
        Update: {
          claimed_at?: string | null
          created_at?: string | null
          email?: string
          id?: string | null
          is_active?: boolean
          name?: string | null
        }
        Relationships: []
      }
      email_log: {
        Row: {
          created_at: string
          error: string | null
          id: number
          kind: string
          meta: Json
          order_id: string | null
          order_ref: string | null
          provider_message_id: string | null
          recipient: string | null
          status: string
          subject: string | null
        }
        Insert: {
          created_at?: string
          error?: string | null
          id?: never
          kind: string
          meta?: Json
          order_id?: string | null
          order_ref?: string | null
          provider_message_id?: string | null
          recipient?: string | null
          status: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: never
          kind?: string
          meta?: Json
          order_id?: string | null
          order_ref?: string | null
          provider_message_id?: string | null
          recipient?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: []
      }
      job_runs: {
        Row: {
          claimed_at: string | null
          detail: Json | null
          finished_at: string | null
          id: number
          job: string
          started_at: string
          status: string
          ticket_expires_at: string | null
          ticket_hash: string | null
          trigger: string
        }
        Insert: {
          claimed_at?: string | null
          detail?: Json | null
          finished_at?: string | null
          id?: never
          job: string
          started_at?: string
          status?: string
          ticket_expires_at?: string | null
          ticket_hash?: string | null
          trigger?: string
        }
        Update: {
          claimed_at?: string | null
          detail?: Json | null
          finished_at?: string | null
          id?: never
          job?: string
          started_at?: string
          status?: string
          ticket_expires_at?: string | null
          ticket_hash?: string | null
          trigger?: string
        }
        Relationships: []
      }
      order_events: {
        Row: {
          created_at: string
          from_status: string | null
          id: number
          kind: string
          note: string | null
          order_id: string
          staff_id: string | null
          to_status: string | null
        }
        Insert: {
          created_at?: string
          from_status?: string | null
          id?: never
          kind: string
          note?: string | null
          order_id: string
          staff_id?: string | null
          to_status?: string | null
        }
        Update: {
          created_at?: string
          from_status?: string | null
          id?: never
          kind?: string
          note?: string | null
          order_id?: string
          staff_id?: string | null
          to_status?: string | null
        }
        Relationships: []
      }
      // Admin upgrade Phase 8 (20261015000600_leads_tabs.sql): contact-form
      // messages, stored as well as emailed. Written by the server only.
      contact_messages: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string
          name: string
          order_number: string | null
          status: string
          status_changed_at: string | null
          status_changed_by: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          order_number?: string | null
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          order_number?: string | null
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
        }
        Relationships: []
      }
      // Careers (20261207151153_job_applications.sql, then
      // 20261207161214_job_applications_gender.sql). Anon may insert the
      // applicant's columns only; id, created_at and status are the table's.
      // shifts, device, internet_type, has_backup_power and
      // expected_salary_pkr are no longer asked, so are optional. Admins may
      // write admin_note, and delete (20261208173612_job_applications_admin.sql).
      job_applications: {
        Row: {
          admin_note: string | null
          city: string
          created_at: string
          device: string | null
          earliest_start_date: string
          education: string | null
          english_level: string
          expected_salary_pkr: number | null
          experience: string
          full_name: string
          gender: string | null
          has_backup_power: boolean | null
          id: string
          internet_type: string | null
          shifts: string[] | null
          status: string
          whatsapp_number: string
          writing_test_reply: string
        }
        Insert: {
          admin_note?: string | null
          city: string
          created_at?: string
          device?: string | null
          earliest_start_date: string
          education?: string | null
          english_level: string
          expected_salary_pkr?: number | null
          experience: string
          full_name: string
          gender?: string | null
          has_backup_power?: boolean | null
          id?: string
          internet_type?: string | null
          shifts?: string[] | null
          status?: string
          whatsapp_number: string
          writing_test_reply: string
        }
        Update: {
          admin_note?: string | null
          city?: string
          created_at?: string
          device?: string | null
          earliest_start_date?: string
          education?: string | null
          english_level?: string
          expected_salary_pkr?: number | null
          experience?: string
          full_name?: string
          gender?: string | null
          has_backup_power?: boolean | null
          id?: string
          internet_type?: string | null
          shifts?: string[] | null
          status?: string
          whatsapp_number?: string
          writing_test_reply?: string
        }
        Relationships: []
      }
      // Admin upgrade Phase 10 (20261015130831_shop_settings.sql).
      shop_settings: {
        Row: {
          upstairs_first_floor: number
          upstairs_per_extra_floor: number
          max_floor: number
          assembly_fee: number
          removal_base_fee: number
          removal_included_seats: number
          removal_per_seat: number
          removal_min_seats: number
          removal_default_seats: number
          removal_max_seats: number
          delivery_window_from_days: number
          delivery_window_to_days: number
          far_window_from_days: number
          far_window_to_days: number
          preferred_earliest_days: number
          preferred_latest_days: number
          tier_electric: number
          tier_roma: number
          tier_standard: number
          tier_excluded: number
          offer_min_price: number
          offer_window_hours: number
          offer_enabled: boolean
          sample_limit: number
          orderflow_enabled: boolean
          tracking_mode: string
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          upstairs_first_floor?: number
          upstairs_per_extra_floor?: number
          max_floor?: number
          assembly_fee?: number
          removal_base_fee?: number
          removal_included_seats?: number
          removal_per_seat?: number
          removal_min_seats?: number
          removal_default_seats?: number
          removal_max_seats?: number
          delivery_window_from_days?: number
          delivery_window_to_days?: number
          far_window_from_days?: number
          far_window_to_days?: number
          preferred_earliest_days?: number
          preferred_latest_days?: number
          tier_electric?: number
          tier_roma?: number
          tier_standard?: number
          tier_excluded?: number
          offer_min_price?: number
          offer_window_hours?: number
          offer_enabled?: boolean
          sample_limit?: number
          orderflow_enabled?: boolean
          tracking_mode?: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          upstairs_first_floor?: number
          upstairs_per_extra_floor?: number
          max_floor?: number
          assembly_fee?: number
          removal_base_fee?: number
          removal_included_seats?: number
          removal_per_seat?: number
          removal_min_seats?: number
          removal_default_seats?: number
          removal_max_seats?: number
          delivery_window_from_days?: number
          delivery_window_to_days?: number
          far_window_from_days?: number
          far_window_to_days?: number
          preferred_earliest_days?: number
          preferred_latest_days?: number
          tier_electric?: number
          tier_roma?: number
          tier_standard?: number
          tier_excluded?: number
          offer_min_price?: number
          offer_window_hours?: number
          offer_enabled?: boolean
          sample_limit?: number
          orderflow_enabled?: boolean
          tracking_mode?: string
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      offer_codes: {
        Row: {
          code: string
          label: string | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          code?: string
          label?: string | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          code?: string
          label?: string | null
          is_active?: boolean
          created_at?: string
        }
        Relationships: []
      }
      meta_signal_holds: {
        Row: {
          order_id: string
          state: string
          set_at: string
          set_by: string | null
        }
        Insert: {
          order_id: string
          state: string
          set_at?: string
          set_by?: string | null
        }
        Update: {
          order_id?: string
          state?: string
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'meta_signal_holds_order_id_fkey'
            columns: ['order_id']
            isOneToOne: true
            referencedRelation: 'orders'
            referencedColumns: ['id']
          },
        ]
      }
      tracking_event_log: {
        Row: {
          id: number
          created_at: string
          platform: string
          event_name: string
          event_id: string | null
          mode: string
          outcome: string
          order_ref: string | null
          payload: Json
        }
        Insert: {
          id?: never
          created_at?: string
          platform: string
          event_name: string
          event_id?: string | null
          mode: string
          outcome: string
          order_ref?: string | null
          payload: Json
        }
        Update: {
          id?: never
          created_at?: string
          platform?: string
          event_name?: string
          event_id?: string | null
          mode?: string
          outcome?: string
          order_ref?: string | null
          payload?: Json
        }
        Relationships: []
      }
      delivery_distance_fees: {
        Row: {
          outcode: string
          fee: number
          region: string
          miles: number | null
          updated_at: string
        }
        Insert: {
          outcode: string
          fee: number
          region: string
          miles?: number | null
          updated_at?: string
        }
        Update: {
          outcode?: string
          fee?: number
          region?: string
          miles?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      health_alerts: {
        Row: {
          check_key: string
          last_alert_at: string | null
          red_since: string | null
          state: string
          updated_at: string
        }
        Insert: {
          check_key: string
          last_alert_at?: string | null
          red_since?: string | null
          state: string
          updated_at?: string
        }
        Update: {
          check_key?: string
          last_alert_at?: string | null
          red_since?: string | null
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      feed_fetches: {
        Row: {
          feed: string
          fetched_at: string
          fetcher: string
          id: number
          item_count: number | null
        }
        Insert: {
          feed: string
          fetched_at?: string
          fetcher: string
          id?: never
          item_count?: number | null
        }
        Update: {
          feed?: string
          fetched_at?: string
          fetcher?: string
          id?: never
          item_count?: number | null
        }
        Relationships: []
      }
      checkout_recovery_leads: {
        Row: {
          arrival_id: string
          basket: Json
          consent_at: string
          consent_copy_version: string
          converted_order_id: string | null
          created_at: string
          data_class: string
          done_at: string | null
          email: string | null
          email_opt_in: boolean
          expires_at: string
          id: string
          phone: string | null
          reference: string
          reminder_emailed_at: string | null
          session_id: string
          status: string
          updated_at: string
          visitor_id: string
          whatsapp_opt_in: boolean
        }
        Insert: {
          arrival_id: string
          basket?: Json
          consent_at?: string
          consent_copy_version?: string
          converted_order_id?: string | null
          created_at?: string
          data_class?: string
          done_at?: string | null
          email?: string | null
          email_opt_in?: boolean
          expires_at?: string
          id?: string
          phone?: string | null
          reference?: string
          reminder_emailed_at?: string | null
          session_id: string
          status?: string
          updated_at?: string
          visitor_id: string
          whatsapp_opt_in?: boolean
        }
        Update: {
          arrival_id?: string
          basket?: Json
          consent_at?: string
          consent_copy_version?: string
          converted_order_id?: string | null
          created_at?: string
          data_class?: string
          done_at?: string | null
          email?: string | null
          email_opt_in?: boolean
          expires_at?: string
          id?: string
          phone?: string | null
          reference?: string
          reminder_emailed_at?: string | null
          session_id?: string
          status?: string
          updated_at?: string
          visitor_id?: string
          whatsapp_opt_in?: boolean
        }
        Relationships: []
      }
      categories: {
        Row: {
          department: string
          intro: string | null
          is_active: boolean
          search_words: string | null
          sort: number
          created_at: string | null
          id: string
          image_url: string | null
          name: string
          parent_id: string | null
          slug: string
        }
        Insert: {
          department?: string
          intro?: string | null
          is_active?: boolean
          search_words?: string | null
          sort?: number
          created_at?: string | null
          id?: string
          image_url?: string | null
          name: string
          parent_id?: string | null
          slug: string
        }
        Update: {
          department?: string
          intro?: string | null
          is_active?: boolean
          search_words?: string | null
          sort?: number
          created_at?: string | null
          id?: string
          image_url?: string | null
          name?: string
          parent_id?: string | null
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      fabric_collections: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          sort: number
          supplier: string
          supplier_handle: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          sort?: number
          supplier?: string
          supplier_handle?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          sort?: number
          supplier?: string
          supplier_handle?: string | null
        }
        Relationships: []
      }
      fabrics: {
        Row: {
          code: string
          collection_id: string
          created_at: string
          hex: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_swatchable: boolean
          name: string
          sort: number
          supplier_title: string | null
        }
        Insert: {
          code: string
          collection_id: string
          created_at?: string
          hex?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_swatchable?: boolean
          name: string
          sort?: number
          supplier_title?: string | null
        }
        Update: {
          code?: string
          collection_id?: string
          created_at?: string
          hex?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_swatchable?: boolean
          name?: string
          sort?: number
          supplier_title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "fabrics_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "fabric_collections"
            referencedColumns: ["id"]
          },
        ]
      }
      main_collections: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          slug: string
          standfirst: string | null
          status: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          slug: string
          standfirst?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          slug?: string
          standfirst?: string | null
          status?: string
        }
        Relationships: []
      }
      newsletter_subscribers: {
        Row: {
          confirm_token: string
          confirmed_at: string | null
          consent_ip: string | null
          consent_user_agent: string | null
          created_at: string
          email: string
          id: string
          last_sent_at: string | null
          status: string
          subscribed_at: string
          unsubscribe_token: string
          unsubscribed_at: string | null
        }
        Insert: {
          confirm_token?: string
          confirmed_at?: string | null
          consent_ip?: string | null
          consent_user_agent?: string | null
          created_at?: string
          email: string
          id?: string
          last_sent_at?: string | null
          status?: string
          subscribed_at?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Update: {
          confirm_token?: string
          confirmed_at?: string | null
          consent_ip?: string | null
          consent_user_agent?: string | null
          created_at?: string
          email?: string
          id?: string
          last_sent_at?: string | null
          status?: string
          subscribed_at?: string
          unsubscribe_token?: string
          unsubscribed_at?: string | null
        }
        Relationships: []
      }
      offer_entitlements: {
        Row: {
          id: string
          token: string
          visitor_id: string
          source: string
          qualifying_arrival_id: string | null
          started_at: string
          expires_at: string
          revoked_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          token?: string
          visitor_id: string
          source: string
          qualifying_arrival_id?: string | null
          started_at?: string
          expires_at: string
          revoked_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          token?: string
          visitor_id?: string
          source?: string
          qualifying_arrival_id?: string | null
          started_at?: string
          expires_at?: string
          revoked_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      offer_excluded_products: {
        Row: {
          product_id: string
          created_at: string
          created_by: string | null
        }
        Insert: {
          product_id: string
          created_at?: string
          created_by?: string | null
        }
        Update: {
          product_id?: string
          created_at?: string
          created_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "offer_excluded_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_product_tiers: {
        Row: {
          product_id: string
          tier: string
        }
        Insert: {
          product_id: string
          tier: string
        }
        Update: {
          product_id?: string
          tier?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_product_tiers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: true
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          custom_title: string | null
          customisation: Json | null
          fabric_code: string | null
          fabric_collection: string | null
          fabric_id: string | null
          fabric_name: string | null
          id: string
          order_id: string
          price_at_time_of_purchase: number
          quantity: number
          variant_id: string
        }
        Insert: {
          custom_title?: string | null
          customisation?: Json | null
          fabric_code?: string | null
          fabric_collection?: string | null
          fabric_id?: string | null
          fabric_name?: string | null
          id?: string
          order_id: string
          price_at_time_of_purchase: number
          quantity: number
          variant_id: string
        }
        Update: {
          custom_title?: string | null
          customisation?: Json | null
          fabric_code?: string | null
          fabric_collection?: string | null
          fabric_id?: string | null
          fabric_name?: string | null
          id?: string
          order_id?: string
          price_at_time_of_purchase?: number
          quantity?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_fabric_id_fkey"
            columns: ["fabric_id"]
            isOneToOne: false
            referencedRelation: "fabrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          created_at: string | null
          customer_email: string | null
          customer_name: string
          customer_phone: string
          customer_ip: string | null
          customer_user_agent: string | null
          delivered_event_sent_at: string | null
          delivered_at: string | null
          processing_at: string | null
          shipped_at: string | null
          review_request_sent_at: string | null
          delivery_floor: number
          delivery_has_lift: boolean
          delivery_total: number
          deposit_paid: number
          deposit_paid_at: string | null
          discount_amount: number
          discount_tier: string | null
          promotion_code: string | null
          offer_source: string | null
          fee_assembly: number
          fee_sofa_removal: number
          fee_distance: number
          delivery_region: string | null
          fee_upstairs: number
          id: string
          items_subtotal: number
          meta_fbc: string | null
          meta_fbp: string | null
          purchase_event_id: string
          purchase_event_sent_at: string | null
          ga_client_id: string | null
          has_made_to_order: boolean
          shipping_address: string
          source: string
          special_instructions: string | null
          status: string | null
          total_amount: number
          wants_assembly: boolean
          wants_sofa_removal: boolean
          sofa_removal_seats: number | null
          preferred_delivery_date: string | null
          visitor_id: string | null
          session_id: string | null
          arrival_id: string | null
          gclid: string | null
          gbraid: string | null
          wbraid: string | null
          fbclid: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_term: string | null
          landing_page: string | null
          referrer: string | null
          whatsapp_reference: string | null
          confirmed_at: string | null
          cancelled_at: string | null
          cancellation_reason: string | null
          is_test: boolean
          test_reason: string | null
          confirmed_by: string | null
          channel: string | null
          manual_acquisition_source: string | null
          manual_acquisition_note: string | null
          manual_acquisition_at: string | null
          visit_matched_at: string | null
          visit_matched_by: string | null
          visit_match_note: string | null
        }
        Insert: {
          created_at?: string | null
          customer_email?: string | null
          customer_name: string
          customer_phone: string
          customer_ip: string | null
          customer_user_agent: string | null
          delivered_event_sent_at?: string | null
          delivered_at?: string | null
          processing_at?: string | null
          shipped_at?: string | null
          review_request_sent_at?: string | null
          delivery_floor?: number
          delivery_has_lift?: boolean
          delivery_total?: number
          deposit_paid?: number
          deposit_paid_at?: string | null
          discount_amount?: number
          discount_tier?: string | null
          promotion_code?: string | null
          offer_source?: string | null
          fee_assembly?: number
          fee_sofa_removal?: number
          fee_distance?: number
          delivery_region?: string | null
          fee_upstairs?: number
          id?: string
          items_subtotal?: number
          meta_fbc?: string | null
          meta_fbp?: string | null
          purchase_event_id?: string
          purchase_event_sent_at?: string | null
          ga_client_id?: string | null
          has_made_to_order?: boolean
          shipping_address: string
          source?: string
          special_instructions?: string | null
          status?: string | null
          total_amount: number
          wants_assembly?: boolean
          wants_sofa_removal?: boolean
          sofa_removal_seats?: number | null
          preferred_delivery_date?: string | null
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_term?: string | null
          landing_page?: string | null
          referrer?: string | null
          whatsapp_reference?: string | null
          confirmed_at?: string | null
          cancelled_at?: string | null
          cancellation_reason?: string | null
          is_test?: boolean
          test_reason?: string | null
          confirmed_by?: string | null
          channel?: string | null
          manual_acquisition_source?: string | null
          manual_acquisition_note?: string | null
          manual_acquisition_at?: string | null
          visit_matched_at?: string | null
          visit_matched_by?: string | null
          visit_match_note?: string | null
        }
        Update: {
          created_at?: string | null
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string
          customer_ip?: string | null
          customer_user_agent?: string | null
          delivered_event_sent_at?: string | null
          delivered_at?: string | null
          review_request_sent_at?: string | null
          delivery_floor?: number
          delivery_has_lift?: boolean
          delivery_total?: number
          deposit_paid?: number
          deposit_paid_at?: string | null
          discount_amount?: number
          discount_tier?: string | null
          promotion_code?: string | null
          offer_source?: string | null
          fee_assembly?: number
          fee_sofa_removal?: number
          fee_distance?: number
          delivery_region?: string | null
          fee_upstairs?: number
          id?: string
          items_subtotal?: number
          meta_fbc?: string | null
          meta_fbp?: string | null
          purchase_event_id?: string
          purchase_event_sent_at?: string | null
          ga_client_id?: string | null
          has_made_to_order?: boolean
          shipping_address?: string
          source?: string
          special_instructions?: string | null
          status?: string | null
          total_amount?: number
          wants_assembly?: boolean
          wants_sofa_removal?: boolean
          sofa_removal_seats?: number | null
          preferred_delivery_date?: string | null
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_term?: string | null
          landing_page?: string | null
          referrer?: string | null
          whatsapp_reference?: string | null
          confirmed_at?: string | null
          cancelled_at?: string | null
          cancellation_reason?: string | null
          is_test?: boolean
          test_reason?: string | null
          confirmed_by?: string | null
          channel?: string | null
          manual_acquisition_source?: string | null
          manual_acquisition_note?: string | null
          manual_acquisition_at?: string | null
          visit_matched_at?: string | null
          visit_matched_by?: string | null
          visit_match_note?: string | null
        }
        Relationships: []
      }
      attribution_sessions: {
        Row: {
          id: string
          visitor_id: string
          session_id: string
          arrival_id: string
          created_at: string
          last_seen_at: string
          first_touch_source: string | null
          first_touch_medium: string | null
          first_touch_campaign: string | null
          first_touch_content: string | null
          first_touch_term: string | null
          last_touch_source: string | null
          last_touch_medium: string | null
          last_touch_campaign: string | null
          last_touch_content: string | null
          last_touch_term: string | null
          gclid: string | null
          gbraid: string | null
          wbraid: string | null
          fbclid: string | null
          ga_client_id: string | null
          meta_fbp: string | null
          meta_fbc: string | null
          landing_page: string | null
          referrer: string | null
          initial_product_id: string | null
          initial_variant_id: string | null
        }
        Insert: {
          id?: string
          visitor_id: string
          session_id: string
          arrival_id: string
          created_at?: string
          last_seen_at?: string
          first_touch_source?: string | null
          first_touch_medium?: string | null
          first_touch_campaign?: string | null
          first_touch_content?: string | null
          first_touch_term?: string | null
          last_touch_source?: string | null
          last_touch_medium?: string | null
          last_touch_campaign?: string | null
          last_touch_content?: string | null
          last_touch_term?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          ga_client_id?: string | null
          meta_fbp?: string | null
          meta_fbc?: string | null
          landing_page?: string | null
          referrer?: string | null
          initial_product_id?: string | null
          initial_variant_id?: string | null
        }
        Update: {
          id?: string
          visitor_id?: string
          session_id?: string
          arrival_id?: string
          created_at?: string
          last_seen_at?: string
          first_touch_source?: string | null
          first_touch_medium?: string | null
          first_touch_campaign?: string | null
          first_touch_content?: string | null
          first_touch_term?: string | null
          last_touch_source?: string | null
          last_touch_medium?: string | null
          last_touch_campaign?: string | null
          last_touch_content?: string | null
          last_touch_term?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          ga_client_id?: string | null
          meta_fbp?: string | null
          meta_fbc?: string | null
          landing_page?: string | null
          referrer?: string | null
          initial_product_id?: string | null
          initial_variant_id?: string | null
        }
        Relationships: []
      }
      whatsapp_enquiries: {
        Row: {
          id: string
          reference: string
          created_at: string
          visitor_id: string | null
          session_id: string | null
          arrival_id: string | null
          page_url: string | null
          page_context: string | null
          product_id: string | null
          variant_id: string | null
          product_name: string | null
          gclid: string | null
          gbraid: string | null
          wbraid: string | null
          fbclid: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_term: string | null
          ga_client_id: string | null
          meta_fbp: string | null
          meta_fbc: string | null
          converted_order_id: string | null
          converted_at: string | null
        }
        Insert: {
          id?: string
          reference: string
          created_at?: string
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          page_url?: string | null
          page_context?: string | null
          product_id?: string | null
          variant_id?: string | null
          product_name?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_term?: string | null
          ga_client_id?: string | null
          meta_fbp?: string | null
          meta_fbc?: string | null
          converted_order_id?: string | null
          converted_at?: string | null
        }
        Update: {
          id?: string
          reference?: string
          created_at?: string
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          page_url?: string | null
          page_context?: string | null
          product_id?: string | null
          variant_id?: string | null
          product_name?: string | null
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          fbclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_term?: string | null
          ga_client_id?: string | null
          meta_fbp?: string | null
          meta_fbc?: string | null
          converted_order_id?: string | null
          converted_at?: string | null
        }
        Relationships: []
      }
      attribution_actions: {
        Row: {
          id: string
          created_at: string
          visitor_id: string | null
          session_id: string | null
          arrival_id: string | null
          action_type: string
          page_url: string | null
          product_id: string | null
          variant_id: string | null
          whatsapp_reference: string | null
          order_id: string | null
          metadata: Json | null
        }
        Insert: {
          id?: string
          created_at?: string
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          action_type: string
          page_url?: string | null
          product_id?: string | null
          variant_id?: string | null
          whatsapp_reference?: string | null
          order_id?: string | null
          metadata?: Json | null
        }
        Update: {
          id?: string
          created_at?: string
          visitor_id?: string | null
          session_id?: string | null
          arrival_id?: string | null
          action_type?: string
          page_url?: string | null
          product_id?: string | null
          variant_id?: string | null
          whatsapp_reference?: string | null
          order_id?: string | null
          metadata?: Json | null
        }
        Relationships: []
      }
      google_offline_conversions: {
        Row: {
          id: string
          order_id: string
          conversion_stage: string
          conversion_time: string
          value: number
          currency: string
          gclid: string | null
          gbraid: string | null
          wbraid: string | null
          customer_email: string | null
          customer_phone: string | null
          customer_first_name: string | null
          customer_last_name: string | null
          customer_postcode: string | null
          upload_status: string
          uploaded_at: string | null
          error_message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          conversion_stage: string
          conversion_time: string
          value: number
          currency?: string
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          customer_first_name?: string | null
          customer_last_name?: string | null
          customer_postcode?: string | null
          upload_status?: string
          uploaded_at?: string | null
          error_message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          conversion_stage?: string
          conversion_time?: string
          value?: number
          currency?: string
          gclid?: string | null
          gbraid?: string | null
          wbraid?: string | null
          customer_email?: string | null
          customer_phone?: string | null
          customer_first_name?: string | null
          customer_last_name?: string | null
          customer_postcode?: string | null
          upload_status?: string
          uploaded_at?: string | null
          error_message?: string | null
          created_at?: string
        }
        Relationships: []
      }
      conversion_events: {
        Row: {
          id: string
          order_id: string | null
          platform: string
          event_name: string
          event_id: string | null
          created_at: string
          sent_at: string | null
          status: string
          response_metadata: Json | null
          error_metadata: Json | null
        }
        Insert: {
          id?: string
          order_id?: string | null
          platform: string
          event_name: string
          event_id?: string | null
          created_at?: string
          sent_at?: string | null
          status?: string
          response_metadata?: Json | null
          error_metadata?: Json | null
        }
        Update: {
          id?: string
          order_id?: string | null
          platform?: string
          event_name?: string
          event_id?: string | null
          created_at?: string
          sent_at?: string | null
          status?: string
          response_metadata?: Json | null
          error_metadata?: Json | null
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          category_id: string
          product_id: string
        }
        Insert: {
          category_id: string
          product_id: string
        }
        Update: {
          category_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_categories_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          options: Json
          is_active: boolean
          color: string | null
          color_hex: string | null
          created_at: string | null
          id: string
          image_url: string | null
          material: string | null
          price_adjustment: number | null
          priority: number | null
          product_id: string
          sku: string
          stock_quantity: number | null
        }
        Insert: {
          options?: Json
          is_active?: boolean
          color?: string | null
          color_hex?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          material?: string | null
          price_adjustment?: number | null
          priority?: number | null
          product_id: string
          sku: string
          stock_quantity?: number | null
        }
        Update: {
          options?: Json
          is_active?: boolean
          color?: string | null
          color_hex?: string | null
          created_at?: string | null
          id?: string
          image_url?: string | null
          material?: string | null
          price_adjustment?: number | null
          priority?: number | null
          product_id?: string
          sku?: string
          stock_quantity?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          product_type: string
          seo_description: string | null
          seo_title: string | null
          average_rating: number | null
          base_price: number
          category_id: string | null
          custom_made: boolean
          created_at: string | null
          description: string | null
          gallery_images: string[] | null
          id: string
          is_active: boolean | null
          is_featured: boolean | null
          main_collection_id: string | null
          origin: string
          review_count: number | null
          size_label: string | null
          slug: string
          specifications: Json | null
          subgroup_label: string | null
          title: string
          variant_group_id: string | null
          was_price: number | null
        }
        Insert: {
          product_type?: string
          seo_description?: string | null
          seo_title?: string | null
          average_rating?: number | null
          base_price: number
          category_id?: string | null
          custom_made?: boolean
          created_at?: string | null
          description?: string | null
          gallery_images?: string[] | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          main_collection_id?: string | null
          origin?: string
          review_count?: number | null
          size_label?: string | null
          slug: string
          specifications?: Json | null
          subgroup_label?: string | null
          title: string
          variant_group_id?: string | null
          was_price?: number | null
        }
        Update: {
          product_type?: string
          seo_description?: string | null
          seo_title?: string | null
          average_rating?: number | null
          base_price?: number
          category_id?: string | null
          custom_made?: boolean
          created_at?: string | null
          description?: string | null
          gallery_images?: string[] | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          main_collection_id?: string | null
          origin?: string
          review_count?: number | null
          size_label?: string | null
          slug?: string
          specifications?: Json | null
          subgroup_label?: string | null
          title?: string
          variant_group_id?: string | null
          was_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_main_collection_id_fkey"
            columns: ["main_collection_id"]
            isOneToOne: false
            referencedRelation: "main_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_variant_group_id_fkey"
            columns: ["variant_group_id"]
            isOneToOne: false
            referencedRelation: "variant_groups"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          customer_name: string | null
          id: string
          image_url: string | null
          order_id: string | null
          is_approved: boolean
          product_id: string | null
          rating: number
          user_id: string | null
        }
        Insert: {
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          image_url?: string | null
          order_id?: string | null
          is_approved?: boolean
          product_id?: string | null
          rating: number
          user_id: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          customer_name?: string | null
          id?: string
          image_url?: string | null
          order_id?: string | null
          is_approved?: boolean
          product_id?: string | null
          rating?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reviews_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      swatch_request_items: {
        Row: {
          fabric_code: string
          fabric_collection: string
          fabric_id: string | null
          fabric_name: string
          id: string
          request_id: string
        }
        Insert: {
          fabric_code: string
          fabric_collection: string
          fabric_id?: string | null
          fabric_name: string
          id?: string
          request_id: string
        }
        Update: {
          fabric_code?: string
          fabric_collection?: string
          fabric_id?: string | null
          fabric_name?: string
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "swatch_request_items_fabric_id_fkey"
            columns: ["fabric_id"]
            isOneToOne: false
            referencedRelation: "fabrics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "swatch_request_items_request_id_fkey"
            columns: ["request_id"]
            isOneToOne: false
            referencedRelation: "swatch_requests"
            referencedColumns: ["id"]
          },
        ]
      }
      swatch_requests: {
        Row: {
          created_at: string
          customer_email: string
          customer_ip: string | null
          customer_name: string
          customer_phone: string | null
          customer_user_agent: string | null
          id: string
          postcode: string
          posted_at: string | null
          shipping_address: string
          status: string
        }
        Insert: {
          created_at?: string
          customer_email: string
          customer_ip?: string | null
          customer_name: string
          customer_phone?: string | null
          customer_user_agent?: string | null
          id?: string
          postcode: string
          posted_at?: string | null
          shipping_address: string
          status?: string
        }
        Update: {
          created_at?: string
          customer_email?: string
          customer_ip?: string | null
          customer_name?: string
          customer_phone?: string | null
          customer_user_agent?: string | null
          id?: string
          postcode?: string
          posted_at?: string | null
          shipping_address?: string
          status?: string
        }
        Relationships: []
      }
      variant_groups: {
        Row: {
          created_at: string | null
          id: string
          name: string
          slug: string
          subgroup_title: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          slug: string
          subgroup_title?: string
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          slug?: string
          subgroup_title?: string
        }
        Relationships: []
      }
      videos: {
        Row: {
          caption: string | null
          created_at: string
          duration: number | null
          height: number | null
          id: string
          is_active: boolean
          kind: string
          product_id: string | null
          public_id: string
          sort_order: number
          url: string
          width: number | null
        }
        Insert: {
          caption?: string | null
          created_at?: string
          duration?: number | null
          height?: number | null
          id?: string
          is_active?: boolean
          kind: string
          product_id?: string | null
          public_id: string
          sort_order?: number
          url: string
          width?: number | null
        }
        Update: {
          caption?: string | null
          created_at?: string
          duration?: number | null
          height?: number | null
          id?: string
          is_active?: boolean
          kind?: string
          product_id?: string | null
          public_id?: string
          sort_order?: number
          url?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "videos_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      wishlist: {
        Row: {
          created_at: string | null
          id: string
          product_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          product_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          product_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wishlist_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      issue_paid_offer_entitlement: {
        Args: {
          p_visitor_id: string
          p_source: string
          p_arrival_id?: string | null
        }
        Returns: Json
      }
      calculate_order_offer: {
        Args: {
          p_items: Json
          p_offer_entitlement_token?: string | null
          p_promotion_code?: string | null
        }
        Returns: Json
      }
      confirm_order: {
        Args: { p_order_id: string }
        Returns: {
          created_at: string
          customer_name: string
          id: string
          shipping_address: string
          status: string
          total_amount: number
        }[]
      }
      is_admin: { Args: never; Returns: boolean }
      site_access_check: { Args: { p_code?: string | null }; Returns: Json }
      claim_admin: { Args: never; Returns: boolean }
      admin_status_snapshot: { Args: never; Returns: Json }
      change_order_status: { Args: { p_order_id: string; p_status: string; p_reason?: string | null }; Returns: Json }
      set_order_test_flag: { Args: { p_order_id: string; p_is_test: boolean; p_reason?: string | null }; Returns: undefined }
      add_order_note: { Args: { p_order_id: string; p_note: string }; Returns: number }
      save_delivery_fees: { Args: { p: Json }; Returns: Json }
      verify_order: { Args: { p_order_id: string }; Returns: Json }
      set_order_source: { Args: { p_order_id: string; p_source: string | null; p_note?: string | null }; Returns: undefined }
      delete_order: { Args: { p_order_id: string }; Returns: boolean }
      set_order_deposit: { Args: { p_order_id: string; p_amount: number }; Returns: undefined }
      order_deposit: { Args: { p_order_id: string }; Returns: Json }
      set_order_channel: { Args: { p_order_id: string; p_channel: string | null }; Returns: undefined }
      find_order_visits: { Args: { p_from: string; p_to: string; p_at: string; p_product_id?: string | null; p_phone?: string | null; p_channel?: string | null }; Returns: Json }
      match_order_visit: { Args: { p_order_id: string; p_session_id: string | null; p_note?: string | null }; Returns: Json }
      search_orders: { Args: { p_query: string }; Returns: string[] }
      order_orderflow_sends: { Args: { p_order_id: string }; Returns: Json }
      send_order_to_orderflow: { Args: { p_order_id: string }; Returns: boolean }
      set_contact_message_status: { Args: { p_id: string; p_status: string }; Returns: undefined }
      claim_lead_reminder: { Args: { p_id: string }; Returns: string }
      release_lead_reminder: { Args: { p_id: string; p_claimed_at: string }; Returns: boolean }
      // Admin upgrade Phase 9 (20261015064636_catalogue.sql).
      save_product: {
        Args: { p_id: string | null; p_product: Json; p_category_ids: string[]; p_canonical_category_id: string | null; p_tier: string | null; p_variants: Json }
        Returns: Json
      }
      delete_product: { Args: { p_id: string }; Returns: undefined }
      delete_category: { Args: { p_id: string }; Returns: undefined }
      delete_variant_group: { Args: { p_id: string }; Returns: undefined }
      delete_fabric: { Args: { p_id: string }; Returns: undefined }
      delete_fabric_collection: { Args: { p_id: string }; Returns: undefined }
      // Admin upgrade Phase 10.
      save_shop_settings: { Args: { p: Json }; Returns: undefined }
      orderflow_status: { Args: Record<string, never>; Returns: Json }
      orderflow_collect_now: { Args: Record<string, never>; Returns: undefined }
      orderflow_send_test: { Args: Record<string, never>; Returns: string }
      set_tracking_mode: { Args: { p_mode: string }; Returns: string }
      /** Reads an order for /confirm-order/[id]. Confirms nothing. */
      order_for_confirmation: {
        Args: { p_order_id: string }
        Returns: Json
      }
      newsletter_confirm: {
        Args: { p_token: string }
        Returns: Json
      }
      newsletter_subscribe: {
        Args: { p_email: string; p_ip?: string; p_user_agent?: string }
        Returns: Json
      }
      newsletter_unsubscribe: {
        Args: { p_token: string }
        Returns: Json
      }
      update_order_details: {
        Args: {
          p_order_id: string
          p_customer_name: string
          p_customer_email: string | null
          p_customer_phone: string
          p_shipping_address: string
          p_special_instructions: string
          p_preferred_delivery_date: string | null
          p_delivery_total: number
          p_items: Json
        }
        Returns: Json
      }
      place_manual_order: {
        Args: {
          // text, and the column is nullable: an order taken on WhatsApp
          // often has a phone number and no email.
          p_customer_email: string | null
          p_customer_name: string
          p_customer_phone: string
          p_delivery_charge?: number
          p_items: Json
          p_shipping_address: string
          p_source?: string
          p_special_instructions: string
          // Optional. See 20260906160000_manual_order_whatsapp_reference.sql.
          p_whatsapp_reference?: string | null
          // Optional. See 20260920100000_manual_order_delivery_date.sql.
          p_preferred_delivery_date?: string | null
          // Optional. See 20261008201013_place_manual_order_lead_reference.sql.
          // A checkout-recovery lead's UKSS-LD-..., which moves that visit's
          // click ids onto the order the way the WhatsApp one does.
          p_lead_reference?: string | null
        }
        Returns: Json
      }
      place_order: {
        Args: {
          p_customer_email: string
          p_customer_name: string
          p_customer_phone: string
          p_delivery_floor?: number
          p_delivery_has_lift?: boolean
          p_expected_total: number
          p_items: Json
          p_offer_entitlement_token?: string | null
          p_promotion_code?: string | null
          p_shipping_address: string
          p_special_instructions: string
          p_wants_assembly?: boolean
          p_wants_sofa_removal?: boolean
          p_sofa_removal_seats?: number | null
          p_preferred_delivery_date?: string | null
        }
        Returns: Json
      }
      place_order_once: {
        Args: {
          p_key: string
          p_customer_email: string
          p_customer_name: string
          p_customer_phone: string
          p_delivery_floor?: number
          p_delivery_has_lift?: boolean
          p_expected_total: number
          p_items: Json
          p_offer_entitlement_token?: string | null
          p_promotion_code?: string | null
          p_shipping_address: string
          p_special_instructions: string
          p_wants_assembly?: boolean
          p_wants_sofa_removal?: boolean
          p_sofa_removal_seats?: number | null
          p_preferred_delivery_date?: string | null
        }
        Returns: Json
      }
      refresh_product_review_stats: {
        Args: { p_product_id: string }
        Returns: undefined
      }
      request_swatches: {
        Args: {
          p_customer_email: string
          p_customer_name: string
          p_customer_phone: string
          p_fabric_ids: string[]
          p_ip?: string
          p_postcode: string
          p_shipping_address: string
          p_user_agent?: string
        }
        Returns: Json
      }
      track_order: {
        Args: { p_postcode: string; p_reference: string }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
