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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accessories: {
        Row: {
          active: boolean
          category: string
          created_at: string
          description: string | null
          id: string
          images: string[]
          price_cents: number
          sku: string | null
          slug: string | null
          sort_order: number
          stock: number
          tags: string[]
          title: string
          updated_at: string
          variants: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category: string
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          price_cents?: number
          sku?: string | null
          slug?: string | null
          sort_order?: number
          stock?: number
          tags?: string[]
          title: string
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Update: {
          active?: boolean
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          price_cents?: number
          sku?: string | null
          slug?: string | null
          sort_order?: number
          stock?: number
          tags?: string[]
          title?: string
          updated_at?: string
          variants?: NonNullable<Json>
        }
        Relationships: []
      }
      accessory_slug_history: {
        Row: {
          accessory_id: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          accessory_id: string
          slug: string
        }
        Update: {
          accessory_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "accessory_slug_history_accessory_id_fkey"
            columns: ["accessory_id"]
            isOneToOne: false
            referencedRelation: "accessories"
            referencedColumns: ["id"]
          },
        ]
      }
      accessory_stock_movements: {
        Row: {
          accessory_id: string
          order_id: string
          quantity: number
          restored: boolean
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          accessory_id: string
          order_id: string
          quantity: number
          restored?: boolean
          variant_id?: string
        }
        Update: {
          accessory_id?: string
          order_id?: string
          quantity?: number
          restored?: boolean
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accessory_stock_movements_accessory_id_fkey"
            columns: ["accessory_id"]
            isOneToOne: false
            referencedRelation: "accessories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accessory_stock_movements_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      accessory_stock_reservations: {
        Row: {
          accessory_id: string
          expires_at: string
          order_id: string
          quantity: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          accessory_id: string
          expires_at: string
          order_id: string
          quantity: number
          variant_id?: string
        }
        Update: {
          accessory_id?: string
          expires_at?: string
          order_id?: string
          quantity?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accessory_stock_reservations_accessory_id_fkey"
            columns: ["accessory_id"]
            isOneToOne: false
            referencedRelation: "accessories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accessory_stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      activation_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string | null
          group_name: string | null
          group_type: string
          id: string
          is_used: boolean
          used_by_jid: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          expires_at?: string | null
          group_name?: string | null
          group_type?: string
          id?: string
          is_used?: boolean
          used_by_jid?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string | null
          group_name?: string | null
          group_type?: string
          id?: string
          is_used?: boolean
          used_by_jid?: string | null
        }
        Relationships: []
      }
      addresses: {
        Row: {
          cep: string
          city: string
          complement: string | null
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          neighborhood: string
          number: string
          recipient_name: string
          state: string
          street: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cep: string
          city: string
          complement?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          neighborhood: string
          number: string
          recipient_name: string
          state: string
          street: string
          user_id: string
        }
        Update: {
          cep?: string
          city?: string
          complement?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          neighborhood?: string
          number?: string
          recipient_name?: string
          state?: string
          street?: string
          user_id?: string
        }
        Relationships: []
      }
      admin_notifications: {
        Row: {
          action: string | null
          created_at: string
          customer_email: string | null
          customer_name: string | null
          dedupe_key: string
          details: NonNullable<Json>
          email_status: NonNullable<Json>
          event_id: string | null
          event_name: string | null
          id: string
          kind: string
          modality: string | null
          read_at: string | null
          scheduled_at: string | null
          source: string | null
          target_code: string | null
          target_id: string
          target_type: string
          title: string
        }
        ComputedFields: never
        Insert: {
          action?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          dedupe_key: string
          details?: NonNullable<Json>
          email_status?: NonNullable<Json>
          event_id?: string | null
          event_name?: string | null
          id?: string
          kind: string
          modality?: string | null
          read_at?: string | null
          scheduled_at?: string | null
          source?: string | null
          target_code?: string | null
          target_id: string
          target_type: string
          title: string
        }
        Update: {
          action?: string | null
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          dedupe_key?: string
          details?: NonNullable<Json>
          email_status?: NonNullable<Json>
          event_id?: string | null
          event_name?: string | null
          id?: string
          kind?: string
          modality?: string | null
          read_at?: string | null
          scheduled_at?: string | null
          source?: string | null
          target_code?: string | null
          target_id?: string
          target_type?: string
          title?: string
        }
        Relationships: []
      }
      app_auction_bids: {
        Row: {
          amount_cents: number
          auto: boolean
          created_at: string
          id: string
          lot_id: string
          user_id: string | null
          user_name: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          auto?: boolean
          created_at?: string
          id?: string
          lot_id: string
          user_id?: string | null
          user_name: string
        }
        Update: {
          amount_cents?: number
          auto?: boolean
          created_at?: string
          id?: string
          lot_id?: string
          user_id?: string | null
          user_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_auction_bids_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "app_auction_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      app_auction_lots: {
        Row: {
          auction_id: string
          bids_count: number
          condition: string | null
          created_at: string
          current_cents: number | null
          details: string | null
          ends_at: string | null
          finalized_at: string | null
          id: string
          increment_cents: number
          leader_id: string | null
          leader_name: string | null
          name: string
          notes: string | null
          opens_at: string | null
          order_id: string | null
          pay_until: string | null
          photos: string[]
          seq: number
          start_cents: number
          status: string
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          bids_count?: number
          condition?: string | null
          created_at?: string
          current_cents?: number | null
          details?: string | null
          ends_at?: string | null
          finalized_at?: string | null
          id?: string
          increment_cents?: number
          leader_id?: string | null
          leader_name?: string | null
          name: string
          notes?: string | null
          opens_at?: string | null
          order_id?: string | null
          pay_until?: string | null
          photos?: string[]
          seq?: number
          start_cents?: number
          status?: string
        }
        Update: {
          auction_id?: string
          bids_count?: number
          condition?: string | null
          created_at?: string
          current_cents?: number | null
          details?: string | null
          ends_at?: string | null
          finalized_at?: string | null
          id?: string
          increment_cents?: number
          leader_id?: string | null
          leader_name?: string | null
          name?: string
          notes?: string | null
          opens_at?: string | null
          order_id?: string | null
          pay_until?: string | null
          photos?: string[]
          seq?: number
          start_cents?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_auction_lots_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "app_auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      app_auction_maxbids: {
        Row: {
          lot_id: string
          max_cents: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          lot_id: string
          max_cents: number
          updated_at?: string
          user_id: string
        }
        Update: {
          lot_id?: string
          max_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "app_auction_maxbids_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "app_auction_lots"
            referencedColumns: ["id"]
          },
        ]
      }
      app_auctions: {
        Row: {
          created_at: string
          description: string | null
          extend_seconds: number
          gap_seconds: number
          id: string
          lot_seconds: number
          payment_hours: number
          starts_at: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          extend_seconds?: number
          gap_seconds?: number
          id?: string
          lot_seconds?: number
          payment_hours?: number
          starts_at?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          extend_seconds?: number
          gap_seconds?: number
          id?: string
          lot_seconds?: number
          payment_hours?: number
          starts_at?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_badges: {
        Row: {
          color: string
          created_at: string
          description: string | null
          icon: string
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      app_binders: {
        Row: {
          created_at: string
          id: string
          items: NonNullable<Json>
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          name: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      app_buy_offers: {
        Row: {
          created_at: string
          id: string
          items: NonNullable<Json>
          notes: string | null
          offer_cash_cents: number | null
          offer_credit_cents: number | null
          seller_name: string
          seller_phone: string
          status: string
          store_notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items: NonNullable<Json>
          notes?: string | null
          offer_cash_cents?: number | null
          offer_credit_cents?: number | null
          seller_name?: string
          seller_phone?: string
          status?: string
          store_notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          offer_cash_cents?: number | null
          offer_credit_cents?: number | null
          seller_name?: string
          seller_phone?: string
          status?: string
          store_notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_friendships: {
        Row: {
          addressee: string
          created_at: string
          id: string
          requester: string
          status: string
        }
        ComputedFields: never
        Insert: {
          addressee: string
          created_at?: string
          id?: string
          requester?: string
          status?: string
        }
        Update: {
          addressee?: string
          created_at?: string
          id?: string
          requester?: string
          status?: string
        }
        Relationships: []
      }
      app_notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          link: string | null
          read: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          link?: string | null
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      app_orders: {
        Row: {
          address: Json | null
          code: string
          cpf: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivery: string
          id: string
          items: NonNullable<Json>
          notes: string | null
          payment: string
          shipping_cents: number
          status: string
          subtotal_cents: number
          total_cents: number
          tracking_code: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          address?: Json | null
          code?: string
          cpf?: string | null
          created_at?: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivery: string
          id?: string
          items: NonNullable<Json>
          notes?: string | null
          payment: string
          shipping_cents: number
          status?: string
          subtotal_cents: number
          total_cents: number
          tracking_code?: string | null
          user_id?: string | null
        }
        Update: {
          address?: Json | null
          code?: string
          cpf?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          delivery?: string
          id?: string
          items?: NonNullable<Json>
          notes?: string | null
          payment?: string
          shipping_cents?: number
          status?: string
          subtotal_cents?: number
          total_cents?: number
          tracking_code?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      app_price_checks: {
        Row: {
          card_name: string
          card_number: string | null
          checked_by: string | null
          collection: string | null
          created_at: string
          id: string
          language: string | null
          liga_url: string | null
          prices: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          card_name: string
          card_number?: string | null
          checked_by?: string | null
          collection?: string | null
          created_at?: string
          id?: string
          language?: string | null
          liga_url?: string | null
          prices?: NonNullable<Json>
        }
        Update: {
          card_name?: string
          card_number?: string | null
          checked_by?: string | null
          collection?: string | null
          created_at?: string
          id?: string
          language?: string | null
          liga_url?: string | null
          prices?: NonNullable<Json>
        }
        Relationships: []
      }
      app_products: {
        Row: {
          card_type: string | null
          collection: string | null
          condition: string | null
          created_at: string
          description: string | null
          finish: string | null
          id: string
          image: string | null
          kind: string
          language: string | null
          name: string
          number: string | null
          pokemon_type: string | null
          preorder: boolean
          price_cents: number
          release_date: string | null
          reservable: boolean
          stock: number
        }
        ComputedFields: never
        Insert: {
          card_type?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          description?: string | null
          finish?: string | null
          id?: string
          image?: string | null
          kind?: string
          language?: string | null
          name: string
          number?: string | null
          pokemon_type?: string | null
          preorder?: boolean
          price_cents?: number
          release_date?: string | null
          reservable?: boolean
          stock?: number
        }
        Update: {
          card_type?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          description?: string | null
          finish?: string | null
          id?: string
          image?: string | null
          kind?: string
          language?: string | null
          name?: string
          number?: string | null
          pokemon_type?: string | null
          preorder?: boolean
          price_cents?: number
          release_date?: string | null
          reservable?: boolean
          stock?: number
        }
        Relationships: []
      }
      app_profiles: {
        Row: {
          address: Json | null
          avatar: string | null
          bio: string | null
          birth_date: string | null
          cpf: string | null
          created_at: string
          email: string
          favorite_wants: NonNullable<Json>
          featured_badges: NonNullable<Json>
          friend_code: string | null
          id: string
          name: string
          phone: string
          player_id: string | null
          role: string
          show_whatsapp: boolean
          staff_pokemon: Json | null
          trainer_name: string
          trainer_name_changed_at: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          address?: Json | null
          avatar?: string | null
          bio?: string | null
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          email?: string
          favorite_wants?: NonNullable<Json>
          featured_badges?: NonNullable<Json>
          friend_code?: string | null
          id: string
          name?: string
          phone?: string
          player_id?: string | null
          role?: string
          show_whatsapp?: boolean
          staff_pokemon?: Json | null
          trainer_name?: string
          trainer_name_changed_at?: string | null
          visibility?: string
        }
        Update: {
          address?: Json | null
          avatar?: string | null
          bio?: string | null
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          email?: string
          favorite_wants?: NonNullable<Json>
          featured_badges?: NonNullable<Json>
          friend_code?: string | null
          id?: string
          name?: string
          phone?: string
          player_id?: string | null
          role?: string
          show_whatsapp?: boolean
          staff_pokemon?: Json | null
          trainer_name?: string
          trainer_name_changed_at?: string | null
          visibility?: string
        }
        Relationships: []
      }
      app_push_tokens: {
        Row: {
          created_at: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          token: string
          user_id?: string
        }
        Update: {
          created_at?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      app_registrations: {
        Row: {
          created_at: string
          deck: string | null
          division: string | null
          id: string
          player_name: string
          tournament_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deck?: string | null
          division?: string | null
          id?: string
          player_name: string
          tournament_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          deck?: string | null
          division?: string | null
          id?: string
          player_name?: string
          tournament_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_registrations_tournament_id_fkey"
            columns: ["tournament_id"]
            isOneToOne: false
            referencedRelation: "app_tournaments"
            referencedColumns: ["id"]
          },
        ]
      }
      app_reservations: {
        Row: {
          created_at: string
          customer_name: string
          customer_phone: string
          expires_at: string
          id: string
          image: string | null
          price_cents: number
          product_id: string
          product_name: string
          qty: number
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name: string
          customer_phone?: string
          expires_at: string
          id?: string
          image?: string | null
          price_cents: number
          product_id: string
          product_name: string
          qty: number
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          customer_name?: string
          customer_phone?: string
          expires_at?: string
          id?: string
          image?: string | null
          price_cents?: number
          product_id?: string
          product_name?: string
          qty?: number
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      app_sanctions: {
        Row: {
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          kind: string
          reason: string
          revoked_at: string | null
          revoked_by_name: string | null
          until: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          kind: string
          reason: string
          revoked_at?: string | null
          revoked_by_name?: string | null
          until?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          created_by_name?: string
          id?: string
          kind?: string
          reason?: string
          revoked_at?: string | null
          revoked_by_name?: string | null
          until?: string | null
          user_id?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      app_staff_secrets: {
        Row: {
          name: string
          updated_at: string
          value: string
        }
        ComputedFields: never
        Insert: {
          name: string
          updated_at?: string
          value: string
        }
        Update: {
          name?: string
          updated_at?: string
          value?: string
        }
        Relationships: []
      }
      app_stock_counts: {
        Row: {
          created_at: string
          created_by_name: string
          finished_at: string | null
          id: string
          items: NonNullable<Json>
          name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_name?: string
          finished_at?: string | null
          id?: string
          items?: NonNullable<Json>
          name: string
          status?: string
        }
        Update: {
          created_at?: string
          created_by_name?: string
          finished_at?: string | null
          id?: string
          items?: NonNullable<Json>
          name?: string
          status?: string
        }
        Relationships: []
      }
      app_stock_moves: {
        Row: {
          by_name: string | null
          created_at: string
          delta: number
          id: string
          product_id: string
          product_name: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          by_name?: string | null
          created_at?: string
          delta: number
          id?: string
          product_id: string
          product_name: string
          reason: string
        }
        Update: {
          by_name?: string | null
          created_at?: string
          delta?: number
          id?: string
          product_id?: string
          product_name?: string
          reason?: string
        }
        Relationships: []
      }
      app_store_config: {
        Row: {
          data: NonNullable<Json>
          id: number
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id?: number
        }
        Update: {
          data?: NonNullable<Json>
          id?: number
        }
        Relationships: []
      }
      app_tournaments: {
        Row: {
          created_at: string
          date: string
          description: string | null
          display: NonNullable<Json>
          entry_fee_cents: number
          game_format: string
          id: string
          location: string
          max_players: number
          name: string
          podium: NonNullable<Json>
          prizes: string | null
          ranking: boolean
          rounds: NonNullable<Json>
          status: string
          structure: string
          swiss_rounds: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          date: string
          description?: string | null
          display?: NonNullable<Json>
          entry_fee_cents?: number
          game_format?: string
          id?: string
          location?: string
          max_players?: number
          name: string
          podium?: NonNullable<Json>
          prizes?: string | null
          ranking?: boolean
          rounds?: NonNullable<Json>
          status?: string
          structure?: string
          swiss_rounds?: number | null
        }
        Update: {
          created_at?: string
          date?: string
          description?: string | null
          display?: NonNullable<Json>
          entry_fee_cents?: number
          game_format?: string
          id?: string
          location?: string
          max_players?: number
          name?: string
          podium?: NonNullable<Json>
          prizes?: string | null
          ranking?: boolean
          rounds?: NonNullable<Json>
          status?: string
          structure?: string
          swiss_rounds?: number | null
        }
        Relationships: []
      }
      app_trade_deals: {
        Row: {
          created_at: string
          description: string
          id: string
          partner: string
          proposer: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          partner: string
          proposer?: string
          status?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          partner?: string
          proposer?: string
          status?: string
        }
        Relationships: []
      }
      app_trade_items: {
        Row: {
          collection: string | null
          condition: string | null
          created_at: string
          finish: string | null
          game: string
          id: string
          language: string | null
          list: string
          name: string
          notes: string | null
          number: string | null
          photo: string | null
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          game?: string
          id?: string
          language?: string | null
          list: string
          name: string
          notes?: string | null
          number?: string | null
          photo?: string | null
          quantity?: number
          user_id?: string
        }
        Update: {
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          game?: string
          id?: string
          language?: string | null
          list?: string
          name?: string
          notes?: string | null
          number?: string | null
          photo?: string | null
          quantity?: number
          user_id?: string
        }
        Relationships: []
      }
      app_trade_ratings: {
        Row: {
          comment: string | null
          created_at: string
          deal_id: string
          id: string
          rated: string
          rater: string
          stars: number
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          deal_id: string
          id?: string
          rated: string
          rater: string
          stars: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          deal_id?: string
          id?: string
          rated?: string
          rater?: string
          stars?: number
        }
        Relationships: [
          {
            foreignKeyName: "app_trade_ratings_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "app_trade_deals"
            referencedColumns: ["id"]
          },
        ]
      }
      arte_em_cards_codes: {
        Row: {
          code: string
          created_at: string
          cycle_end: string
          cycle_start: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          cycle_end: string
          cycle_start: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          cycle_end?: string
          cycle_start?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      auction_bids: {
        Row: {
          amount: number
          announced: boolean
          auction_id: string
          bidder_name: string | null
          created_at: string
          id: string
          item_id: string | null
          item_name: string
          order_id: string | null
          phone: string
          sequence: number
          status: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          announced?: boolean
          auction_id: string
          bidder_name?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          item_name: string
          order_id?: string | null
          phone: string
          sequence?: number
          status?: string
        }
        Update: {
          amount?: number
          announced?: boolean
          auction_id?: string
          bidder_name?: string | null
          created_at?: string
          id?: string
          item_id?: string | null
          item_name?: string
          order_id?: string | null
          phone?: string
          sequence?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_bids_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_bids_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "auction_items"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_items: {
        Row: {
          auction_id: string
          bid_increment: number
          block_number: number
          buyout_price: number | null
          created_at: string
          description: string | null
          extra_prices: NonNullable<Json>
          final_bid: number | null
          id: string
          image_url: string | null
          name: string
          quantity: number
          sequence: number
          starting_price: number
          status: string
          winner_name: string | null
          winner_phone: string | null
        }
        ComputedFields: never
        Insert: {
          auction_id: string
          bid_increment?: number
          block_number?: number
          buyout_price?: number | null
          created_at?: string
          description?: string | null
          extra_prices?: NonNullable<Json>
          final_bid?: number | null
          id?: string
          image_url?: string | null
          name: string
          quantity?: number
          sequence?: number
          starting_price?: number
          status?: string
          winner_name?: string | null
          winner_phone?: string | null
        }
        Update: {
          auction_id?: string
          bid_increment?: number
          block_number?: number
          buyout_price?: number | null
          created_at?: string
          description?: string | null
          extra_prices?: NonNullable<Json>
          final_bid?: number | null
          id?: string
          image_url?: string | null
          name?: string
          quantity?: number
          sequence?: number
          starting_price?: number
          status?: string
          winner_name?: string | null
          winner_phone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "auction_items_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_payment_links: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          order_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_payment_links_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_schedules: {
        Row: {
          action: string
          auction_id: string
          created_at: string
          error_message: string | null
          group_jid: string
          id: string
          scheduled_time: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          auction_id: string
          created_at?: string
          error_message?: string | null
          group_jid: string
          id?: string
          scheduled_time: string
          status?: string
          updated_at?: string
        }
        Update: {
          action?: string
          auction_id?: string
          created_at?: string
          error_message?: string | null
          group_jid?: string
          id?: string
          scheduled_time?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_schedules_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      auction_winner_changes: {
        Row: {
          actor_id: string
          auction_item_id: string
          created_at: string
          id: string
          new_bid_id: string
          new_unit_price_cents: number
          new_user_id: string
          previous_bid_id: string
          previous_unit_price_cents: number
          previous_user_id: string
          reason: string
          source_order_id: string
          target_order_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          auction_item_id: string
          created_at?: string
          id: string
          new_bid_id: string
          new_unit_price_cents: number
          new_user_id: string
          previous_bid_id: string
          previous_unit_price_cents: number
          previous_user_id: string
          reason: string
          source_order_id: string
          target_order_id: string
        }
        Update: {
          actor_id?: string
          auction_item_id?: string
          created_at?: string
          id?: string
          new_bid_id?: string
          new_unit_price_cents?: number
          new_user_id?: string
          previous_bid_id?: string
          previous_unit_price_cents?: number
          previous_user_id?: string
          reason?: string
          source_order_id?: string
          target_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "auction_winner_changes_auction_item_id_fkey"
            columns: ["auction_item_id"]
            isOneToOne: false
            referencedRelation: "auction_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_winner_changes_new_bid_id_fkey"
            columns: ["new_bid_id"]
            isOneToOne: false
            referencedRelation: "auction_bids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_winner_changes_previous_bid_id_fkey"
            columns: ["previous_bid_id"]
            isOneToOne: false
            referencedRelation: "auction_bids"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_winner_changes_source_order_id_fkey"
            columns: ["source_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auction_winner_changes_target_order_id_fkey"
            columns: ["target_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      auctions: {
        Row: {
          auction_number: number
          block_actions: NonNullable<Json>
          block_delay_seconds: number
          closed_at: string | null
          closing_message: string | null
          created_at: string
          description: string | null
          group_jid: string
          id: string
          item_delay_seconds: number
          scheduled_end: string
          scheduled_start: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auction_number?: number
          block_actions?: NonNullable<Json>
          block_delay_seconds?: number
          closed_at?: string | null
          closing_message?: string | null
          created_at?: string
          description?: string | null
          group_jid: string
          id?: string
          item_delay_seconds?: number
          scheduled_end: string
          scheduled_start: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          auction_number?: number
          block_actions?: NonNullable<Json>
          block_delay_seconds?: number
          closed_at?: string | null
          closing_message?: string | null
          created_at?: string
          description?: string | null
          group_jid?: string
          id?: string
          item_delay_seconds?: number
          scheduled_end?: string
          scheduled_start?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      banners: {
        Row: {
          active: boolean
          alt: string | null
          created_at: string
          id: string
          image_url: string
          link_url: string | null
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          alt?: string | null
          created_at?: string
          id?: string
          image_url: string
          link_url?: string | null
          sort_order?: number
          updated_at?: string
        }
        Update: {
          active?: boolean
          alt?: string | null
          created_at?: string
          id?: string
          image_url?: string
          link_url?: string | null
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      bot_command_queue: {
        Row: {
          args: NonNullable<Json>
          command: string
          created_at: string
          id: string
          status: string
          target_bot: string | null
          target_group: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          args?: NonNullable<Json>
          command: string
          created_at?: string
          id?: string
          status?: string
          target_bot?: string | null
          target_group?: string | null
          updated_at?: string
        }
        Update: {
          args?: NonNullable<Json>
          command?: string
          created_at?: string
          id?: string
          status?: string
          target_bot?: string | null
          target_group?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      bot_groups: {
        Row: {
          activated_at: string
          group_jid: string
          group_name: string | null
          group_type: string
          id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activated_at?: string
          group_jid: string
          group_name?: string | null
          group_type?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Update: {
          activated_at?: string
          group_jid?: string
          group_name?: string | null
          group_type?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      bot_instances: {
        Row: {
          bot_number: string | null
          command: string | null
          id: string
          process_name: string
          qr_code_base64: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bot_number?: string | null
          command?: string | null
          id?: string
          process_name: string
          qr_code_base64?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          bot_number?: string | null
          command?: string | null
          id?: string
          process_name?: string
          qr_code_base64?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      card_interest: {
        Row: {
          card_id: string
          created_at: string
          id: string
          last_seen_at: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          id?: string
          last_seen_at?: string
          source: string
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          id?: string
          last_seen_at?: string
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_interest_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      card_price_history: {
        Row: {
          card_id: string
          id: string
          price_cents: number
          recorded_at: string
          source: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          id?: string
          price_cents: number
          recorded_at?: string
          source?: string
        }
        Update: {
          card_id?: string
          id?: string
          price_cents?: number
          recorded_at?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_price_history_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      card_price_watch: {
        Row: {
          card_id: string
          last_min_price_cents: number
          previous_min_price_cents: number | null
          price_dropped_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          last_min_price_cents: number
          previous_min_price_cents?: number | null
          price_dropped_at?: string | null
          updated_at?: string
        }
        Update: {
          card_id?: string
          last_min_price_cents?: number
          previous_min_price_cents?: number | null
          price_dropped_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      card_prices: {
        Row: {
          card_name: string
          card_number: string
          collection: string
          created_at: string
          finish: string
          id: string
          language: string
          last_error: string | null
          price_cents: number | null
          source_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          card_name: string
          card_number: string
          collection: string
          created_at?: string
          finish: string
          id?: string
          language: string
          last_error?: string | null
          price_cents?: number | null
          source_url?: string | null
          updated_at?: string
        }
        Update: {
          card_name?: string
          card_number?: string
          collection?: string
          created_at?: string
          finish?: string
          id?: string
          language?: string
          last_error?: string | null
          price_cents?: number | null
          source_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      card_scanner_batches: {
        Row: {
          created_at: string
          id: string
          payload: NonNullable<Json>
          result: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          payload: NonNullable<Json>
          result: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          payload?: NonNullable<Json>
          result?: NonNullable<Json>
          user_id?: string
        }
        Relationships: []
      }
      card_stack_items: {
        Row: {
          auction_date: string | null
          auction_name: string | null
          card_id: string
          card_image: string | null
          card_name: string
          card_number: string | null
          collection: string | null
          condition: string | null
          created_at: string
          finish: string | null
          id: string
          language: string | null
          order_id: string | null
          order_item_id: string | null
          picked_at: string | null
          picked_by: string | null
          quantity: number
          service_order_id: string | null
          stack_id: string
          status: string
          unit_price_cents: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auction_date?: string | null
          auction_name?: string | null
          card_id: string
          card_image?: string | null
          card_name: string
          card_number?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          id?: string
          language?: string | null
          order_id?: string | null
          order_item_id?: string | null
          picked_at?: string | null
          picked_by?: string | null
          quantity: number
          service_order_id?: string | null
          stack_id: string
          status?: string
          unit_price_cents?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          auction_date?: string | null
          auction_name?: string | null
          card_id?: string
          card_image?: string | null
          card_name?: string
          card_number?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          id?: string
          language?: string | null
          order_id?: string | null
          order_item_id?: string | null
          picked_at?: string | null
          picked_by?: string | null
          quantity?: number
          service_order_id?: string | null
          stack_id?: string
          status?: string
          unit_price_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_stack_items_service_order_fk"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "card_stack_items_stack_id_fkey"
            columns: ["stack_id"]
            isOneToOne: false
            referencedRelation: "card_stacks"
            referencedColumns: ["id"]
          },
        ]
      }
      card_stacks: {
        Row: {
          created_at: string
          expires_at: string
          expiry_notice_sent_at: string | null
          id: string
          reminder_24h_sent_at: string | null
          reminder_48h_sent_at: string | null
          reminder_7d_sent_at: string | null
          started_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          expiry_notice_sent_at?: string | null
          id?: string
          reminder_24h_sent_at?: string | null
          reminder_48h_sent_at?: string | null
          reminder_7d_sent_at?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          expiry_notice_sent_at?: string | null
          id?: string
          reminder_24h_sent_at?: string | null
          reminder_48h_sent_at?: string | null
          reminder_7d_sent_at?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      card_stats: {
        Row: {
          card_key: string
          created_at: string
          last_viewed_at: string
          views: number
        }
        ComputedFields: never
        Insert: {
          card_key: string
          created_at?: string
          last_viewed_at?: string
          views?: number
        }
        Update: {
          card_key?: string
          created_at?: string
          last_viewed_at?: string
          views?: number
        }
        Relationships: []
      }
      card_stock_changes: {
        Row: {
          card_id: string | null
          card_name: string
          card_number: string
          changed_at: string
          changed_by: string | null
          collection: string
          condition: string | null
          delta: number
          finish: string | null
          id: string
          language: string | null
          new_stock: number
          previous_stock: number
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          card_id?: string | null
          card_name: string
          card_number: string
          changed_at?: string
          changed_by?: string | null
          collection: string
          condition?: string | null
          delta: number
          finish?: string | null
          id?: string
          language?: string | null
          new_stock: number
          previous_stock: number
          reason?: string | null
        }
        Update: {
          card_id?: string | null
          card_name?: string
          card_number?: string
          changed_at?: string
          changed_by?: string | null
          collection?: string
          condition?: string | null
          delta?: number
          finish?: string | null
          id?: string
          language?: string | null
          new_stock?: number
          previous_stock?: number
          reason?: string | null
        }
        Relationships: []
      }
      cards: {
        Row: {
          base_price_cents: number | null
          card_number: string
          category: Database["public"]["Enums"]["card_category"]
          collection: string
          condition: Database["public"]["Enums"]["card_condition"]
          created_at: string
          created_by: string | null
          event_reserved: number
          finish: Database["public"]["Enums"]["card_finish"]
          id: string
          illustrator_id: string | null
          image: string
          language: Database["public"]["Enums"]["card_language"]
          liga_subcategory: string | null
          name: string
          pokemon_type: string | null
          stock: number
          trainer_subcategory: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          base_price_cents?: number | null
          card_number: string
          category?: Database["public"]["Enums"]["card_category"]
          collection: string
          condition?: Database["public"]["Enums"]["card_condition"]
          created_at?: string
          created_by?: string | null
          event_reserved?: number
          finish: Database["public"]["Enums"]["card_finish"]
          id?: string
          illustrator_id?: string | null
          image?: string
          language: Database["public"]["Enums"]["card_language"]
          liga_subcategory?: string | null
          name: string
          pokemon_type?: string | null
          stock?: number
          trainer_subcategory?: string | null
          updated_at?: string
        }
        Update: {
          base_price_cents?: number | null
          card_number?: string
          category?: Database["public"]["Enums"]["card_category"]
          collection?: string
          condition?: Database["public"]["Enums"]["card_condition"]
          created_at?: string
          created_by?: string | null
          event_reserved?: number
          finish?: Database["public"]["Enums"]["card_finish"]
          id?: string
          illustrator_id?: string | null
          image?: string
          language?: Database["public"]["Enums"]["card_language"]
          liga_subcategory?: string | null
          name?: string
          pokemon_type?: string | null
          stock?: number
          trainer_subcategory?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cards_illustrator_id_fkey"
            columns: ["illustrator_id"]
            isOneToOne: false
            referencedRelation: "illustrators"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_fulfillment_intents: {
        Row: {
          choice: NonNullable<Json>
          created_at: string
          existing_group_id: string | null
          failure_reason: string | null
          group_id: string | null
          notified_at: string | null
          order_id: string
          previous_schedules: string | null
          processed_at: string | null
          selected_ids: string[]
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          choice: NonNullable<Json>
          created_at?: string
          existing_group_id?: string | null
          failure_reason?: string | null
          group_id?: string | null
          notified_at?: string | null
          order_id: string
          previous_schedules?: string | null
          processed_at?: string | null
          selected_ids: string[]
          state?: string
          user_id: string
        }
        Update: {
          choice?: NonNullable<Json>
          created_at?: string
          existing_group_id?: string | null
          failure_reason?: string | null
          group_id?: string | null
          notified_at?: string | null
          order_id?: string
          previous_schedules?: string | null
          processed_at?: string | null
          selected_ids?: string[]
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_fulfillment_intents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          active: boolean
          amount_cents: number | null
          balance_cents: number | null
          code: string
          created_at: string
          expires_at: string | null
          id: string
          max_discount_cents: number | null
          max_uses: number
          max_uses_per_user: number | null
          notes: string | null
          percent: number | null
          updated_at: string
          used_count: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount_cents?: number | null
          balance_cents?: number | null
          code: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_discount_cents?: number | null
          max_uses?: number
          max_uses_per_user?: number | null
          notes?: string | null
          percent?: number | null
          updated_at?: string
          used_count?: number
          user_id?: string | null
        }
        Update: {
          active?: boolean
          amount_cents?: number | null
          balance_cents?: number | null
          code?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          max_discount_cents?: number | null
          max_uses?: number
          max_uses_per_user?: number | null
          notes?: string | null
          percent?: number | null
          updated_at?: string
          used_count?: number
          user_id?: string | null
        }
        Relationships: []
      }
      customer_credit_accounts: {
        Row: {
          balance_cents: number
          reserved_cents: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance_cents?: number
          reserved_cents?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance_cents?: number
          reserved_cents?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_credit_entries: {
        Row: {
          actor_id: string | null
          amount_cents: number
          balance_after_cents: number
          created_at: string
          description: string
          id: string
          operation_key: string
          order_id: string | null
          refund_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          amount_cents: number
          balance_after_cents: number
          created_at?: string
          description: string
          id?: string
          operation_key: string
          order_id?: string | null
          refund_id?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          amount_cents?: number
          balance_after_cents?: number
          created_at?: string
          description?: string
          id?: string
          operation_key?: string
          order_id?: string | null
          refund_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_credit_entries_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_credit_entries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "customer_credit_accounts"
            referencedColumns: ["user_id"]
          },
        ]
      }
      customer_finance_audit: {
        Row: {
          action: string
          actor_id: string | null
          amount_cents: number | null
          created_at: string
          id: string
          order_id: string | null
          reason: string | null
          refund_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          amount_cents?: number | null
          created_at?: string
          id?: string
          order_id?: string | null
          reason?: string | null
          refund_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          amount_cents?: number | null
          created_at?: string
          id?: string
          order_id?: string | null
          reason?: string | null
          refund_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_finance_audit_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_finance_audit_refund_id_fkey"
            columns: ["refund_id"]
            isOneToOne: false
            referencedRelation: "customer_refunds"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_payment_attempts: {
        Row: {
          created_at: string
          credit_cents: number
          id: string
          operation_key: string
          order_id: string
          provider: string
          provider_cents: number
          provider_environment: string
          provider_id: string | null
          settled_at: string | null
          status: string
          total_cents: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_cents: number
          id?: string
          operation_key: string
          order_id: string
          provider: string
          provider_cents: number
          provider_environment?: string
          provider_id?: string | null
          settled_at?: string | null
          status?: string
          total_cents: number
          user_id: string
        }
        Update: {
          created_at?: string
          credit_cents?: number
          id?: string
          operation_key?: string
          order_id?: string
          provider?: string
          provider_cents?: number
          provider_environment?: string
          provider_id?: string | null
          settled_at?: string | null
          status?: string
          total_cents?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_payment_attempts_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_refunds: {
        Row: {
          amount_cents: number
          approved_by: string | null
          cancellation_quantity: number | null
          choice: string | null
          chosen_at: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          credit_cents: number
          decision_reason: string | null
          email_status: string | null
          external_confirmed_cents: number
          id: string
          item_id: string | null
          operation_key: string
          order_id: string
          provider_cents: number
          provider_id: string | null
          provider_refund_id: string | null
          reason: string
          status: string
          token_expires_at: string
          token_hash: string
          token_version: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          approved_by?: string | null
          cancellation_quantity?: number | null
          choice?: string | null
          chosen_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          credit_cents?: number
          decision_reason?: string | null
          email_status?: string | null
          external_confirmed_cents?: number
          id?: string
          item_id?: string | null
          operation_key: string
          order_id: string
          provider_cents?: number
          provider_id?: string | null
          provider_refund_id?: string | null
          reason: string
          status?: string
          token_expires_at: string
          token_hash: string
          token_version?: number
          user_id: string
        }
        Update: {
          amount_cents?: number
          approved_by?: string | null
          cancellation_quantity?: number | null
          choice?: string | null
          chosen_at?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          credit_cents?: number
          decision_reason?: string | null
          email_status?: string | null
          external_confirmed_cents?: number
          id?: string
          item_id?: string | null
          operation_key?: string
          order_id?: string
          provider_cents?: number
          provider_id?: string | null
          provider_refund_id?: string | null
          reason?: string
          status?: string
          token_expires_at?: string
          token_hash?: string
          token_version?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_refunds_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      deck_cards: {
        Row: {
          card_id: string
          category: string | null
          created_at: string
          deck_id: string
          id: string
          quantity: number
        }
        ComputedFields: never
        Insert: {
          card_id: string
          category?: string | null
          created_at?: string
          deck_id: string
          id?: string
          quantity?: number
        }
        Update: {
          card_id?: string
          category?: string | null
          created_at?: string
          deck_id?: string
          id?: string
          quantity?: number
        }
        Relationships: [
          {
            foreignKeyName: "deck_cards_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deck_cards_deck_id_fkey"
            columns: ["deck_id"]
            isOneToOne: false
            referencedRelation: "decks"
            referencedColumns: ["id"]
          },
        ]
      }
      decks: {
        Row: {
          created_at: string
          description: string | null
          format: string | null
          id: string
          is_public: boolean
          name: string
          share_token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          format?: string | null
          id?: string
          is_public?: boolean
          name: string
          share_token?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          format?: string | null
          id?: string
          is_public?: boolean
          name?: string
          share_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          batch_id: string | null
          body_html: string | null
          created_at: string
          error_message: string | null
          from_email: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          subject: string | null
          template_name: string
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          body_html?: string | null
          created_at?: string
          error_message?: string | null
          from_email?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          subject?: string | null
          template_name: string
        }
        Update: {
          batch_id?: string | null
          body_html?: string | null
          created_at?: string
          error_message?: string | null
          from_email?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          subject?: string | null
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_attendances: {
        Row: {
          created_at: string
          email: string | null
          event_id: string
          full_name: string | null
          id: string
          user_id: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          event_id: string
          full_name?: string | null
          id?: string
          user_id: string
          whatsapp?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          event_id?: string
          full_name?: string | null
          id?: string
          user_id?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_attendances_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          cancelled_at: string | null
          checked_in_at: string | null
          checked_in_by: string | null
          confirmed_at: string
          created_at: string
          email: string | null
          event_id: string
          full_name: string
          id: string
          phone: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          confirmed_at?: string
          created_at?: string
          email?: string | null
          event_id: string
          full_name: string
          id?: string
          phone?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          checked_in_at?: string | null
          checked_in_by?: string | null
          confirmed_at?: string
          created_at?: string
          email?: string | null
          event_id?: string
          full_name?: string
          id?: string
          phone?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "public_events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          end_date: string
          end_time: string
          id: string
          name: string
          per_day_times: Json | null
          start_date: string
          start_time: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          end_date: string
          end_time: string
          id?: string
          name: string
          per_day_times?: Json | null
          start_date: string
          start_time: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          end_date?: string
          end_time?: string
          id?: string
          name?: string
          per_day_times?: Json | null
          start_date?: string
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      flash_offers: {
        Row: {
          active: boolean
          card_id: string
          created_at: string
          created_by: string | null
          discount_percent: number
          ends_at: string
          id: string
          max_uses: number | null
          starts_at: string
          updated_at: string
          uses_count: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          card_id: string
          created_at?: string
          created_by?: string | null
          discount_percent: number
          ends_at: string
          id?: string
          max_uses?: number | null
          starts_at?: string
          updated_at?: string
          uses_count?: number
        }
        Update: {
          active?: boolean
          card_id?: string
          created_at?: string
          created_by?: string | null
          discount_percent?: number
          ends_at?: string
          id?: string
          max_uses?: number | null
          starts_at?: string
          updated_at?: string
          uses_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "flash_offers_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
        ]
      }
      hub_fee_payments: {
        Row: {
          amount_cents: number
          attempt_number: number
          created_at: string
          created_by: string | null
          creation_state: string
          currency: string
          expires_at: string | null
          group_id: string
          id: string
          last_error: string | null
          mercadopago_id: string | null
          paid_at: string | null
          payment_method: string
          pix_qr_code: string | null
          pix_qr_code_base64: string | null
          provider_checked_at: string | null
          provider_status: string | null
          reference: string
          schedule_snapshot: Json | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          attempt_number?: number
          created_at?: string
          created_by?: string | null
          creation_state?: string
          currency?: string
          expires_at?: string | null
          group_id: string
          id?: string
          last_error?: string | null
          mercadopago_id?: string | null
          paid_at?: string | null
          payment_method?: string
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          provider_checked_at?: string | null
          provider_status?: string | null
          reference: string
          schedule_snapshot?: Json | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount_cents?: number
          attempt_number?: number
          created_at?: string
          created_by?: string | null
          creation_state?: string
          currency?: string
          expires_at?: string | null
          group_id?: string
          id?: string
          last_error?: string | null
          mercadopago_id?: string | null
          paid_at?: string | null
          payment_method?: string
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          provider_checked_at?: string | null
          provider_status?: string | null
          reference?: string
          schedule_snapshot?: Json | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_fee_payments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "hub_group_progress"
            referencedColumns: ["group_id"]
          },
        ]
      }
      hub_group_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          group_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          group_id: string
          id?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          group_id?: string
          id?: string
        }
        Relationships: []
      }
      hub_group_progress: {
        Row: {
          created_at: string
          group_id: string
          schedule_state: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          schedule_state?: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          created_at?: string
          group_id?: string
          schedule_state?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      hub_order_progress: {
        Row: {
          group_id: string
          operational_status: string
          order_id: string
          received_at: string | null
          separated_at: string | null
          tracking_code: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          operational_status?: string
          order_id: string
          received_at?: string | null
          separated_at?: string | null
          tracking_code?: string | null
          updated_at?: string
        }
        Update: {
          group_id?: string
          operational_status?: string
          order_id?: string
          received_at?: string | null
          separated_at?: string | null
          tracking_code?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hub_order_progress_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "hub_group_progress"
            referencedColumns: ["group_id"]
          },
          {
            foreignKeyName: "hub_order_progress_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      illustrators: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      japanese_card_names: {
        Row: {
          local_id: string
          name_en: string
          name_ja: string
          set_id: string
        }
        ComputedFields: never
        Insert: {
          local_id: string
          name_en: string
          name_ja: string
          set_id: string
        }
        Update: {
          local_id?: string
          name_en?: string
          name_ja?: string
          set_id?: string
        }
        Relationships: []
      }
      japanese_set_names: {
        Row: {
          name_en: string
          name_ja: string
          set_id: string
        }
        ComputedFields: never
        Insert: {
          name_en: string
          name_ja: string
          set_id: string
        }
        Update: {
          name_en?: string
          name_ja?: string
          set_id?: string
        }
        Relationships: []
      }
      loyalty_points_ledger: {
        Row: {
          created_at: string
          delta: number
          description: string | null
          id: string
          metadata: NonNullable<Json>
          order_id: string | null
          reason: string
          user_id: string
          year_bucket: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          reason: string
          user_id: string
          year_bucket?: number | null
        }
        Update: {
          created_at?: string
          delta?: number
          description?: string | null
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          reason?: string
          user_id?: string
          year_bucket?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_points_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_settings: {
        Row: {
          birthday_bonus_points: number
          cents_per_redeem_block: number
          expiration_months: number
          gold_multiplier_bp: number
          gold_threshold: number
          id: boolean
          min_redeem_points: number
          points_per_redeem_block: number
          reais_per_point: number
          signup_bonus_points: number
          silver_multiplier_bp: number
          silver_threshold: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          birthday_bonus_points?: number
          cents_per_redeem_block?: number
          expiration_months?: number
          gold_multiplier_bp?: number
          gold_threshold?: number
          id?: boolean
          min_redeem_points?: number
          points_per_redeem_block?: number
          reais_per_point?: number
          signup_bonus_points?: number
          silver_multiplier_bp?: number
          silver_threshold?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          birthday_bonus_points?: number
          cents_per_redeem_block?: number
          expiration_months?: number
          gold_multiplier_bp?: number
          gold_threshold?: number
          id?: boolean
          min_redeem_points?: number
          points_per_redeem_block?: number
          reais_per_point?: number
          signup_bonus_points?: number
          silver_multiplier_bp?: number
          silver_threshold?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      loyalty_settings_log: {
        Row: {
          after: NonNullable<Json>
          before: NonNullable<Json>
          changed_by: string | null
          created_at: string
          id: string
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          after: NonNullable<Json>
          before: NonNullable<Json>
          changed_by?: string | null
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          after?: NonNullable<Json>
          before?: NonNullable<Json>
          changed_by?: string | null
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      mcp_access_audit: {
        Row: {
          action: string
          created_at: string
          id: string
          outcome: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          outcome: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          outcome?: string
          user_id?: string
        }
        Relationships: []
      }
      mcp_write_log: {
        Row: {
          action: string
          changed_fields: string[]
          created_at: string
          id: string
          idempotency_key: string
          outcome: string
          result: Json | null
          target_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_fields?: string[]
          created_at?: string
          id?: string
          idempotency_key: string
          outcome?: string
          result?: Json | null
          target_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          changed_fields?: string[]
          created_at?: string
          id?: string
          idempotency_key?: string
          outcome?: string
          result?: Json | null
          target_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      melhorenvio_tokens: {
        Row: {
          access_token: string
          created_at: string
          environment: string
          expires_at: string
          id: number
          refresh_token: string
          scope: string | null
          updated_at: string
          user_email: string | null
        }
        ComputedFields: never
        Insert: {
          access_token: string
          created_at?: string
          environment?: string
          expires_at: string
          id?: number
          refresh_token: string
          scope?: string | null
          updated_at?: string
          user_email?: string | null
        }
        Update: {
          access_token?: string
          created_at?: string
          environment?: string
          expires_at?: string
          id?: number
          refresh_token?: string
          scope?: string | null
          updated_at?: string
          user_email?: string | null
        }
        Relationships: []
      }
      order_admin_notes: {
        Row: {
          created_at: string
          created_by: string | null
          internal_notes: string | null
          order_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          internal_notes?: string | null
          order_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          internal_notes?: string | null
          order_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_admin_notes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: true
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          cancelled_at: string | null
          cancelled_quantity: number
          card_id: string
          card_image: string | null
          card_name: string
          card_number: string | null
          collection: string | null
          condition: string | null
          created_at: string
          finish: string | null
          id: string
          language: string | null
          liga_subcategory: string | null
          order_id: string
          picked_at: string | null
          picked_by: string | null
          quantity: number
          refund_cents: number
          refund_coupon_code: string | null
          refund_method: string | null
          refund_notes: string | null
          unit_price_cents: number
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          cancelled_quantity?: number
          card_id: string
          card_image?: string | null
          card_name: string
          card_number?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          id?: string
          language?: string | null
          liga_subcategory?: string | null
          order_id: string
          picked_at?: string | null
          picked_by?: string | null
          quantity: number
          refund_cents?: number
          refund_coupon_code?: string | null
          refund_method?: string | null
          refund_notes?: string | null
          unit_price_cents: number
        }
        Update: {
          cancelled_at?: string | null
          cancelled_quantity?: number
          card_id?: string
          card_image?: string | null
          card_name?: string
          card_number?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          finish?: string | null
          id?: string
          language?: string | null
          liga_subcategory?: string | null
          order_id?: string
          picked_at?: string | null
          picked_by?: string | null
          quantity?: number
          refund_cents?: number
          refund_coupon_code?: string | null
          refund_method?: string | null
          refund_notes?: string | null
          unit_price_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          arte_em_cards_code: string | null
          auction_id: string | null
          bundle_discount_cents: number
          buyer_received_at: string | null
          buyer_received_by: string | null
          carrier: string | null
          cep: string
          city: string
          complement: string | null
          coupon_code: string | null
          coupon_discount_cents: number
          cpf: string | null
          created_at: string
          discount_cents: number
          email: string
          event_added_by: string | null
          event_added_manually_at: string | null
          event_id: string | null
          event_previous: Json | null
          finance_settled_at: string | null
          fulfillment_data: Json | null
          fulfillment_group_code: number | null
          fulfillment_group_id: string | null
          fulfillment_history: NonNullable<Json>
          fulfillment_operation_key: string | null
          fulfillment_service_order_id: string | null
          hand_delivery_fee_confirmed_at: string | null
          hand_delivery_fee_confirmed_by: string | null
          hand_delivery_fee_history: NonNullable<Json>
          hand_delivery_fee_status: string | null
          id: string
          is_group_primary: boolean
          manual_adjustments: NonNullable<Json>
          manual_created_at: string | null
          manual_created_by: string | null
          manual_created_by_email: string | null
          manual_source: string | null
          mercadopago_payment_id: string | null
          neighborhood: string
          notes: string | null
          number: string
          origin: string
          payment_method: string
          payment_note: string | null
          payment_paid_at: string | null
          phone: string | null
          pix_discount_cents: number
          pix_expires_at: string | null
          pix_qr_code: string | null
          pix_qr_code_base64: string | null
          points_discount_cents: number
          points_earned: number
          points_redeemed: number
          pre_cancel_status: string | null
          recipient_name: string
          refunded_cents: number
          reschedule_required: boolean
          schedule_history: NonNullable<Json>
          schedule_kind: string | null
          schedule_reopened_at: string | null
          scheduled_at: string | null
          shipping_cost_cents: number
          shipping_edit_history: NonNullable<Json>
          shipping_edited_by_admin_at: string | null
          shipping_method: string
          state: string
          status: string
          stock_decremented: boolean
          stock_reservation_expires_at: string | null
          store_credit_cents: number
          street: string
          stripe_payment_intent: string | null
          stripe_session_id: string | null
          subtotal_cents: number
          superfrete_error: string | null
          superfrete_label_url: string | null
          superfrete_order_id: string | null
          superfrete_service_id: string | null
          superfrete_service_name: string | null
          superfrete_status: string | null
          total_cents: number
          tracking_code: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string
          wallet_deduction_cents: number
          app_order_json: Json | null
          app_order_modality: string | null
          auction_order_reassignable: boolean | null
        }
        ComputedFields:
          | "app_order_json"
          | "app_order_modality"
          | "auction_order_reassignable"
        Insert: {
          arte_em_cards_code?: string | null
          auction_id?: string | null
          bundle_discount_cents?: number
          buyer_received_at?: string | null
          buyer_received_by?: string | null
          carrier?: string | null
          cep: string
          city: string
          complement?: string | null
          coupon_code?: string | null
          coupon_discount_cents?: number
          cpf?: string | null
          created_at?: string
          discount_cents?: number
          email: string
          event_added_by?: string | null
          event_added_manually_at?: string | null
          event_id?: string | null
          event_previous?: Json | null
          finance_settled_at?: string | null
          fulfillment_data?: Json | null
          fulfillment_group_code?: number | null
          fulfillment_group_id?: string | null
          fulfillment_history?: NonNullable<Json>
          fulfillment_operation_key?: string | null
          fulfillment_service_order_id?: string | null
          hand_delivery_fee_confirmed_at?: string | null
          hand_delivery_fee_confirmed_by?: string | null
          hand_delivery_fee_history?: NonNullable<Json>
          hand_delivery_fee_status?: string | null
          id?: string
          is_group_primary?: boolean
          manual_adjustments?: NonNullable<Json>
          manual_created_at?: string | null
          manual_created_by?: string | null
          manual_created_by_email?: string | null
          manual_source?: string | null
          mercadopago_payment_id?: string | null
          neighborhood: string
          notes?: string | null
          number: string
          origin?: string
          payment_method?: string
          payment_note?: string | null
          payment_paid_at?: string | null
          phone?: string | null
          pix_discount_cents?: number
          pix_expires_at?: string | null
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          points_discount_cents?: number
          points_earned?: number
          points_redeemed?: number
          pre_cancel_status?: string | null
          recipient_name: string
          refunded_cents?: number
          reschedule_required?: boolean
          schedule_history?: NonNullable<Json>
          schedule_kind?: string | null
          schedule_reopened_at?: string | null
          scheduled_at?: string | null
          shipping_cost_cents?: number
          shipping_edit_history?: NonNullable<Json>
          shipping_edited_by_admin_at?: string | null
          shipping_method: string
          state: string
          status?: string
          stock_decremented?: boolean
          stock_reservation_expires_at?: string | null
          store_credit_cents?: number
          street: string
          stripe_payment_intent?: string | null
          stripe_session_id?: string | null
          subtotal_cents: number
          superfrete_error?: string | null
          superfrete_label_url?: string | null
          superfrete_order_id?: string | null
          superfrete_service_id?: string | null
          superfrete_service_name?: string | null
          superfrete_status?: string | null
          total_cents: number
          tracking_code?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id: string
          wallet_deduction_cents?: number
        }
        Update: {
          arte_em_cards_code?: string | null
          auction_id?: string | null
          bundle_discount_cents?: number
          buyer_received_at?: string | null
          buyer_received_by?: string | null
          carrier?: string | null
          cep?: string
          city?: string
          complement?: string | null
          coupon_code?: string | null
          coupon_discount_cents?: number
          cpf?: string | null
          created_at?: string
          discount_cents?: number
          email?: string
          event_added_by?: string | null
          event_added_manually_at?: string | null
          event_id?: string | null
          event_previous?: Json | null
          finance_settled_at?: string | null
          fulfillment_data?: Json | null
          fulfillment_group_code?: number | null
          fulfillment_group_id?: string | null
          fulfillment_history?: NonNullable<Json>
          fulfillment_operation_key?: string | null
          fulfillment_service_order_id?: string | null
          hand_delivery_fee_confirmed_at?: string | null
          hand_delivery_fee_confirmed_by?: string | null
          hand_delivery_fee_history?: NonNullable<Json>
          hand_delivery_fee_status?: string | null
          id?: string
          is_group_primary?: boolean
          manual_adjustments?: NonNullable<Json>
          manual_created_at?: string | null
          manual_created_by?: string | null
          manual_created_by_email?: string | null
          manual_source?: string | null
          mercadopago_payment_id?: string | null
          neighborhood?: string
          notes?: string | null
          number?: string
          origin?: string
          payment_method?: string
          payment_note?: string | null
          payment_paid_at?: string | null
          phone?: string | null
          pix_discount_cents?: number
          pix_expires_at?: string | null
          pix_qr_code?: string | null
          pix_qr_code_base64?: string | null
          points_discount_cents?: number
          points_earned?: number
          points_redeemed?: number
          pre_cancel_status?: string | null
          recipient_name?: string
          refunded_cents?: number
          reschedule_required?: boolean
          schedule_history?: NonNullable<Json>
          schedule_kind?: string | null
          schedule_reopened_at?: string | null
          scheduled_at?: string | null
          shipping_cost_cents?: number
          shipping_edit_history?: NonNullable<Json>
          shipping_edited_by_admin_at?: string | null
          shipping_method?: string
          state?: string
          status?: string
          stock_decremented?: boolean
          stock_reservation_expires_at?: string | null
          store_credit_cents?: number
          street?: string
          stripe_payment_intent?: string | null
          stripe_session_id?: string | null
          subtotal_cents?: number
          superfrete_error?: string | null
          superfrete_label_url?: string | null
          superfrete_order_id?: string | null
          superfrete_service_id?: string | null
          superfrete_service_name?: string | null
          superfrete_status?: string | null
          total_cents?: number
          tracking_code?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string
          wallet_deduction_cents?: number
        }
        Relationships: [
          {
            foreignKeyName: "orders_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "auctions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_fulfillment_service_order_id_fkey"
            columns: ["fulfillment_service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      panels: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          id: string
          images: string[]
          price_cents: number
          sort_order: number
          stock: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          price_cents?: number
          sort_order?: number
          stock?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          price_cents?: number
          sort_order?: number
          stock?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      post_purchase_surveys: {
        Row: {
          comment: string | null
          created_at: string
          how_found_us: string | null
          id: string
          order_id: string
          satisfaction: number | null
          skipped: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          how_found_us?: string | null
          id?: string
          order_id: string
          satisfaction?: number | null
          skipped?: boolean
          user_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          how_found_us?: string | null
          id?: string
          order_id?: string
          satisfaction?: number | null
          skipped?: boolean
          user_id?: string
        }
        Relationships: []
      }
      presale_pages: {
        Row: {
          created_at: string
          ends_at: string | null
          id: string
          is_active: boolean
          slug: string
          sort_order: number
          starts_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          slug: string
          sort_order?: number
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          slug?: string
          sort_order?: number
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      presale_products: {
        Row: {
          available_from: string | null
          created_at: string
          description: string
          id: string
          image_url: string | null
          image_urls: string[]
          language: string | null
          name: string
          page_id: string
          payment_options: NonNullable<Json>
          price_cents: number
          quantity: number
          release_year: number | null
          sort_order: number
          updated_at: string
          whatsapp_button_text: string
          whatsapp_message_template: string
        }
        ComputedFields: never
        Insert: {
          available_from?: string | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          image_urls?: string[]
          language?: string | null
          name: string
          page_id: string
          payment_options?: NonNullable<Json>
          price_cents?: number
          quantity?: number
          release_year?: number | null
          sort_order?: number
          updated_at?: string
          whatsapp_button_text?: string
          whatsapp_message_template?: string
        }
        Update: {
          available_from?: string | null
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          image_urls?: string[]
          language?: string | null
          name?: string
          page_id?: string
          payment_options?: NonNullable<Json>
          price_cents?: number
          quantity?: number
          release_year?: number | null
          sort_order?: number
          updated_at?: string
          whatsapp_button_text?: string
          whatsapp_message_template?: string
        }
        Relationships: [
          {
            foreignKeyName: "presale_products_page_id_fkey"
            columns: ["page_id"]
            isOneToOne: false
            referencedRelation: "presale_pages"
            referencedColumns: ["id"]
          },
        ]
      }
      price_update_runs: {
        Row: {
          error_count: number
          finished_at: string | null
          id: string
          notes: string | null
          started_at: string
          status: string
          total_variants: number
          trigger: string
          updated_count: number
        }
        ComputedFields: never
        Insert: {
          error_count?: number
          finished_at?: string | null
          id?: string
          notes?: string | null
          started_at?: string
          status?: string
          total_variants?: number
          trigger?: string
          updated_count?: number
        }
        Update: {
          error_count?: number
          finished_at?: string | null
          id?: string
          notes?: string | null
          started_at?: string
          status?: string
          total_variants?: number
          trigger?: string
          updated_count?: number
        }
        Relationships: []
      }
      product_stock_changes: {
        Row: {
          changed_at: string
          changed_by: string | null
          delta: number
          id: number
          new_stock: number
          previous_stock: number
          product_id: string
          product_table: string
          title: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          delta: number
          id?: never
          new_stock?: number
          previous_stock?: number
          product_id: string
          product_table: string
          title: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          delta?: number
          id?: never
          new_stock?: number
          previous_stock?: number
          product_id?: string
          product_table?: string
          title?: string
        }
        Relationships: []
      }
      product_stock_reservations: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          order_id: string
          product_id: string
          product_kind: string
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          order_id: string
          product_id: string
          product_kind: string
          quantity: number
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string
          product_id?: string
          product_kind?: string
          quantity?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          birth_date: string | null
          cpf: string | null
          created_at: string
          favorite_categories: string[]
          favorite_pokemons: string[]
          full_name: string | null
          id: string
          mp_customer_id: string | null
          phone: string | null
          updated_at: string
          user_id: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          favorite_categories?: string[]
          favorite_pokemons?: string[]
          full_name?: string | null
          id?: string
          mp_customer_id?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
          whatsapp?: string | null
        }
        Update: {
          birth_date?: string | null
          cpf?: string | null
          created_at?: string
          favorite_categories?: string[]
          favorite_pokemons?: string[]
          full_name?: string | null
          id?: string
          mp_customer_id?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
          whatsapp?: string | null
        }
        Relationships: []
      }
      public_events: {
        Row: {
          additional_info: string | null
          address: string | null
          capacity: number | null
          cover_image: string | null
          created_at: string
          description: string | null
          end_time: string
          event_date: string
          id: string
          location_name: string | null
          publication_status: string
          registration_status: string
          short_description: string | null
          slug: string
          start_time: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          additional_info?: string | null
          address?: string | null
          capacity?: number | null
          cover_image?: string | null
          created_at?: string
          description?: string | null
          end_time: string
          event_date: string
          id?: string
          location_name?: string | null
          publication_status?: string
          registration_status?: string
          short_description?: string | null
          slug: string
          start_time: string
          title: string
          updated_at?: string
        }
        Update: {
          additional_info?: string | null
          address?: string | null
          capacity?: number | null
          cover_image?: string | null
          created_at?: string
          description?: string | null
          end_time?: string
          event_date?: string
          id?: string
          location_name?: string | null
          publication_status?: string
          registration_status?: string
          short_description?: string | null
          slug?: string
          start_time?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      quote_access_links: {
        Row: {
          created_at: string
          quote_id: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          quote_id: string
          token_hash: string
        }
        Update: {
          created_at?: string
          quote_id?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_access_links_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_items: {
        Row: {
          card_id: string
          card_name: string
          card_number: string
          category: Database["public"]["Enums"]["card_category"] | null
          finish: Database["public"]["Enums"]["card_finish"]
          id: string
          image_url: string | null
          price_cents: number | null
          quote_id: string
          selected: boolean
          set_id: string
          set_name: string
          unavailable: boolean
        }
        ComputedFields: never
        Insert: {
          card_id: string
          card_name: string
          card_number: string
          category?: Database["public"]["Enums"]["card_category"] | null
          finish: Database["public"]["Enums"]["card_finish"]
          id?: string
          image_url?: string | null
          price_cents?: number | null
          quote_id: string
          selected?: boolean
          set_id: string
          set_name: string
          unavailable?: boolean
        }
        Update: {
          card_id?: string
          card_name?: string
          card_number?: string
          category?: Database["public"]["Enums"]["card_category"] | null
          finish?: Database["public"]["Enums"]["card_finish"]
          id?: string
          image_url?: string | null
          price_cents?: number | null
          quote_id?: string
          selected?: boolean
          set_id?: string
          set_name?: string
          unavailable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "quote_items_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          created_at: string
          customer_name: string
          customer_whatsapp: string
          expires_at: string | null
          id: string
          order_id: string | null
          priced_by: string | null
          selected_at: string | null
          sent_at: string | null
          status: string
          terms_accepted_at: string | null
          terms_version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          customer_name: string
          customer_whatsapp: string
          expires_at?: string | null
          id?: string
          order_id?: string | null
          priced_by?: string | null
          selected_at?: string | null
          sent_at?: string | null
          status?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
        }
        Update: {
          created_at?: string
          customer_name?: string
          customer_whatsapp?: string
          expires_at?: string | null
          id?: string
          order_id?: string | null
          priced_by?: string | null
          selected_at?: string | null
          sent_at?: string | null
          status?: string
          terms_accepted_at?: string | null
          terms_version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quotes_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      raffle_admin_logs: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          raffle_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          raffle_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          raffle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "raffle_admin_logs_raffle_id_fkey"
            columns: ["raffle_id"]
            isOneToOne: false
            referencedRelation: "raffles"
            referencedColumns: ["id"]
          },
        ]
      }
      raffle_entries: {
        Row: {
          created_at: string
          entry_code: string
          id: string
          raffle_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_code: string
          id?: string
          raffle_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_code?: string
          id?: string
          raffle_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "raffle_entries_raffle_id_fkey"
            columns: ["raffle_id"]
            isOneToOne: false
            referencedRelation: "raffles"
            referencedColumns: ["id"]
          },
        ]
      }
      raffle_winners: {
        Row: {
          created_at: string
          entry_id: string
          id: string
          notes: string | null
          order_id: string | null
          raffle_id: string
          reserved_until: string | null
          round: number
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entry_id: string
          id?: string
          notes?: string | null
          order_id?: string | null
          raffle_id: string
          reserved_until?: string | null
          round?: number
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_id?: string
          id?: string
          notes?: string | null
          order_id?: string | null
          raffle_id?: string
          reserved_until?: string | null
          round?: number
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "raffle_winners_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "raffle_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "raffle_winners_raffle_id_fkey"
            columns: ["raffle_id"]
            isOneToOne: false
            referencedRelation: "raffles"
            referencedColumns: ["id"]
          },
        ]
      }
      raffles: {
        Row: {
          closes_at: string
          created_at: string
          created_by: string | null
          draw_at: string | null
          entry_limit_per_user: number
          id: string
          opens_at: string
          payment_deadline_hours: number
          product_id: string | null
          product_image: string | null
          product_name: string
          product_price_cents: number
          product_type: string
          rules: string | null
          status: string
          title: string
          units: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          closes_at: string
          created_at?: string
          created_by?: string | null
          draw_at?: string | null
          entry_limit_per_user?: number
          id?: string
          opens_at: string
          payment_deadline_hours?: number
          product_id?: string | null
          product_image?: string | null
          product_name: string
          product_price_cents?: number
          product_type?: string
          rules?: string | null
          status?: string
          title: string
          units?: number
          updated_at?: string
        }
        Update: {
          closes_at?: string
          created_at?: string
          created_by?: string | null
          draw_at?: string | null
          entry_limit_per_user?: number
          id?: string
          opens_at?: string
          payment_deadline_hours?: number
          product_id?: string | null
          product_image?: string | null
          product_name?: string
          product_price_cents?: number
          product_type?: string
          rules?: string | null
          status?: string
          title?: string
          units?: number
          updated_at?: string
        }
        Relationships: []
      }
      saved_cards: {
        Row: {
          brand: string | null
          cardholder_name: string | null
          created_at: string
          exp_month: number | null
          exp_year: number | null
          id: string
          last_four: string
          mp_card_id: string
          mp_customer_id: string
          payment_method_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          cardholder_name?: string | null
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          last_four: string
          mp_card_id: string
          mp_customer_id: string
          payment_method_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          brand?: string | null
          cardholder_name?: string | null
          created_at?: string
          exp_month?: number | null
          exp_year?: number | null
          id?: string
          last_four?: string
          mp_card_id?: string
          mp_customer_id?: string
          payment_method_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      schedule_exceptions: {
        Row: {
          admin_email: string | null
          admin_id: string
          affected_count: number
          created_at: string
          group_id: string | null
          id: string
          mode: string | null
          new_value: string | null
          operation_key: string | null
          order_id: string
          previous_value: string | null
          reason: string
          rules: string[]
          scheduled_at: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          admin_email?: string | null
          admin_id: string
          affected_count?: number
          created_at?: string
          group_id?: string | null
          id?: string
          mode?: string | null
          new_value?: string | null
          operation_key?: string | null
          order_id: string
          previous_value?: string | null
          reason: string
          rules: string[]
          scheduled_at?: string | null
          source: string
        }
        Update: {
          admin_email?: string | null
          admin_id?: string
          affected_count?: number
          created_at?: string
          group_id?: string | null
          id?: string
          mode?: string | null
          new_value?: string | null
          operation_key?: string | null
          order_id?: string
          previous_value?: string | null
          reason?: string
          rules?: string[]
          scheduled_at?: string | null
          source?: string
        }
        Relationships: []
      }
      sealed_products: {
        Row: {
          active: boolean
          age_rating: string | null
          collection: string | null
          condition: string | null
          created_at: string
          description: string | null
          distribution: string | null
          id: string
          images: string[]
          is_preorder: boolean
          language: string | null
          price_cents: number
          product_type: string | null
          release_date: string | null
          sku: string | null
          sort_order: number
          stock: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          age_rating?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          description?: string | null
          distribution?: string | null
          id?: string
          images?: string[]
          is_preorder?: boolean
          language?: string | null
          price_cents?: number
          product_type?: string | null
          release_date?: string | null
          sku?: string | null
          sort_order?: number
          stock?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          age_rating?: string | null
          collection?: string | null
          condition?: string | null
          created_at?: string
          description?: string | null
          distribution?: string | null
          id?: string
          images?: string[]
          is_preorder?: boolean
          language?: string | null
          price_cents?: number
          product_type?: string | null
          release_date?: string | null
          sku?: string | null
          sort_order?: number
          stock?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      service_orders: {
        Row: {
          amount_cents: number
          arte_em_cards_code: string | null
          carrier: string | null
          cep: string | null
          city: string | null
          code: number
          complement: string | null
          created_at: string
          edit_history: NonNullable<Json>
          event_id: string | null
          fee_status: string | null
          id: string
          method: string
          neighborhood: string | null
          notes: string | null
          number: string | null
          payment_order_id: string | null
          phone: string | null
          recipient_name: string | null
          schedule_kind: string | null
          scheduled_at: string | null
          shipping_cost_cents: number
          stack_id: string
          state: string | null
          status: string
          street: string | null
          tracking_code: string | null
          tracking_url: string | null
          updated_at: string
          user_id: string
          whatsapp_sent_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          arte_em_cards_code?: string | null
          carrier?: string | null
          cep?: string | null
          city?: string | null
          code?: number
          complement?: string | null
          created_at?: string
          edit_history?: NonNullable<Json>
          event_id?: string | null
          fee_status?: string | null
          id?: string
          method: string
          neighborhood?: string | null
          notes?: string | null
          number?: string | null
          payment_order_id?: string | null
          phone?: string | null
          recipient_name?: string | null
          schedule_kind?: string | null
          scheduled_at?: string | null
          shipping_cost_cents?: number
          stack_id: string
          state?: string | null
          status?: string
          street?: string | null
          tracking_code?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id: string
          whatsapp_sent_at?: string | null
        }
        Update: {
          amount_cents?: number
          arte_em_cards_code?: string | null
          carrier?: string | null
          cep?: string | null
          city?: string | null
          code?: number
          complement?: string | null
          created_at?: string
          edit_history?: NonNullable<Json>
          event_id?: string | null
          fee_status?: string | null
          id?: string
          method?: string
          neighborhood?: string | null
          notes?: string | null
          number?: string | null
          payment_order_id?: string | null
          phone?: string | null
          recipient_name?: string | null
          schedule_kind?: string | null
          scheduled_at?: string | null
          shipping_cost_cents?: number
          stack_id?: string
          state?: string | null
          status?: string
          street?: string | null
          tracking_code?: string | null
          tracking_url?: string | null
          updated_at?: string
          user_id?: string
          whatsapp_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_stack_id_fkey"
            columns: ["stack_id"]
            isOneToOne: false
            referencedRelation: "card_stacks"
            referencedColumns: ["id"]
          },
        ]
      }
      site_popups: {
        Row: {
          active: boolean
          body_html: string
          button_action: string
          button_bg_color: string | null
          button_enabled: boolean
          button_label: string | null
          button_target: string | null
          button_text_color: string | null
          created_at: string
          ends_at: string | null
          icon_bg_color: string | null
          icon_color: string | null
          icon_key: string
          id: string
          image_url: string | null
          is_promo_code: boolean
          link_url: string | null
          popup_key: string | null
          promo_bg_color: string | null
          promo_code: string | null
          promo_text_color: string | null
          show_on_notices: boolean
          sort_order: number
          starts_at: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          body_html?: string
          button_action?: string
          button_bg_color?: string | null
          button_enabled?: boolean
          button_label?: string | null
          button_target?: string | null
          button_text_color?: string | null
          created_at?: string
          ends_at?: string | null
          icon_bg_color?: string | null
          icon_color?: string | null
          icon_key?: string
          id?: string
          image_url?: string | null
          is_promo_code?: boolean
          link_url?: string | null
          popup_key?: string | null
          promo_bg_color?: string | null
          promo_code?: string | null
          promo_text_color?: string | null
          show_on_notices?: boolean
          sort_order?: number
          starts_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          body_html?: string
          button_action?: string
          button_bg_color?: string | null
          button_enabled?: boolean
          button_label?: string | null
          button_target?: string | null
          button_text_color?: string | null
          created_at?: string
          ends_at?: string | null
          icon_bg_color?: string | null
          icon_color?: string | null
          icon_key?: string
          id?: string
          image_url?: string | null
          is_promo_code?: boolean
          link_url?: string | null
          popup_key?: string | null
          promo_bg_color?: string | null
          promo_code?: string | null
          promo_text_color?: string | null
          show_on_notices?: boolean
          sort_order?: number
          starts_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      stock_alerts: {
        Row: {
          card_collection: string
          card_key: string
          card_name: string
          card_number: string
          created_at: string
          email: string
          id: string
          notified_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_collection: string
          card_key: string
          card_name: string
          card_number: string
          created_at?: string
          email: string
          id?: string
          notified_at?: string | null
          user_id: string
        }
        Update: {
          card_collection?: string
          card_key?: string
          card_name?: string
          card_number?: string
          created_at?: string
          email?: string
          id?: string
          notified_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      stock_reservations: {
        Row: {
          card_id: string
          created_at: string
          expires_at: string
          id: string
          order_id: string | null
          quantity: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_id: string
          created_at?: string
          expires_at: string
          id?: string
          order_id?: string | null
          quantity: number
          user_id: string
        }
        Update: {
          card_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          order_id?: string | null
          quantity?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_reservations_card_id_fkey"
            columns: ["card_id"]
            isOneToOne: false
            referencedRelation: "cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_reservations_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      videogames: {
        Row: {
          active: boolean
          condition: string
          created_at: string
          description: string | null
          id: string
          images: string[]
          includes_box: boolean
          platform: string
          price_cents: number
          region: string | null
          sort_order: number
          stock: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          condition?: string
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          includes_box?: boolean
          platform?: string
          price_cents?: number
          region?: string | null
          sort_order?: number
          stock?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          condition?: string
          created_at?: string
          description?: string | null
          id?: string
          images?: string[]
          includes_box?: boolean
          platform?: string
          price_cents?: number
          region?: string | null
          sort_order?: number
          stock?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      wishlist: {
        Row: {
          card_key: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          card_key: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          card_key?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      wishlist_share_tokens: {
        Row: {
          created_at: string
          id: string
          revoked_at: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          revoked_at?: string | null
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          revoked_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      app_catalog: {
        Row: {
          card_type: string | null
          collection: string | null
          condition: string | null
          created_at: string | null
          description: string | null
          finish: string | null
          id: string | null
          image: string | null
          kind: string | null
          language: string | null
          name: string | null
          number: string | null
          pokemon_type: string | null
          preorder: boolean | null
          price_cents: number | null
          release_date: string | null
          reservable: boolean | null
          stock: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      app_public_trainers: {
        Row: {
          avatar: string | null
          bio: string | null
          city: string | null
          created_at: string | null
          favorite_wants: Json | null
          featured_badges: Json | null
          friend_code: string | null
          id: string | null
          role: string | null
          staff_pokemon: Json | null
          state: string | null
          trainer_name: string | null
          visibility: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          avatar?: string | null
          bio?: string | null
          city?: never
          created_at?: string | null
          favorite_wants?: Json | null
          featured_badges?: Json | null
          friend_code?: string | null
          id?: string | null
          role?: string | null
          staff_pokemon?: Json | null
          state?: never
          trainer_name?: string | null
          visibility?: string | null
          whatsapp?: never
        }
        Update: {
          avatar?: string | null
          bio?: string | null
          city?: never
          created_at?: string | null
          favorite_wants?: Json | null
          featured_badges?: Json | null
          friend_code?: string | null
          id?: string | null
          role?: string | null
          staff_pokemon?: Json | null
          state?: never
          trainer_name?: string | null
          visibility?: string | null
          whatsapp?: never
        }
        Relationships: []
      }
    }
    Functions: {
      accessory_claim_order_stock: {
        Args: { p_order: string }
        Returns: boolean
      }
      accessory_decrement_order: {
        Args: { p_order: string }
        Returns: undefined
      }
      accessory_reserve_order: {
        Args: { p_expires: string; p_order: string }
        Returns: undefined
      }
      accessory_restore_order: { Args: { p_order: string }; Returns: undefined }
      admin_change_auction_winner: {
        Args: {
          p_amount_cents: number
          p_candidate_bid_id: string
          p_item_id: string
          p_operation_id: string
          p_reason: string
          p_source_order_id: string
          p_target_user_id: string
        }
        Returns: Json
      }
      admin_merge_customer_accounts: {
        Args: { _source: string; _target: string }
        Returns: Json
      }
      admin_preview_auction_winner_change: {
        Args: { p_item_id: string }
        Returns: Json
      }
      admin_search_customers: {
        Args: { _limit: number; _offset: number; _search: string }
        Returns: {
          birth_date: string
          cpf: string
          created_at: string
          email: string
          full_name: string
          orders_count: number
          phone: string
          total: number
          user_id: string
          whatsapp: string
        }[]
      }
      admin_search_orders_for_merge: {
        Args: { _q: string; _target: string }
        Returns: {
          created_at: string
          order_id: string
          origin: string
          owner_email: string
          owner_name: string
          status: string
          total_cents: number
          user_id: string
        }[]
      }
      app_adjust_stock: {
        Args: { p_delta: number; p_product: string; p_reason: string }
        Returns: undefined
      }
      app_admin_loyalty_adjust: {
        Args: { p_delta: number; p_reason: string; p_user: string }
        Returns: number
      }
      app_admin_loyalty_customers: {
        Args: { p_limit?: number; p_search?: string }
        Returns: Json
      }
      app_admin_loyalty_history: { Args: { p_user: string }; Returns: Json }
      app_admin_loyalty_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      app_admin_order: { Args: { p_id: string }; Returns: Json }
      app_admin_order_counts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      app_admin_orders: {
        Args: {
          p_limit?: number
          p_modality?: string
          p_offset?: number
          p_origin?: string
          p_search?: string
          p_statuses?: string[]
        }
        Returns: Json
      }
      app_admin_rename_trainer: {
        Args: { p_name: string; p_user: string }
        Returns: undefined
      }
      app_admin_surveys: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: Json
      }
      app_answer_deal: {
        Args: { p_accept: boolean; p_id: string }
        Returns: undefined
      }
      app_apply_count: { Args: { p_id: string }; Returns: undefined }
      app_auction_bid: {
        Args: { p_lot: string; p_max_cents: number }
        Returns: Json
      }
      app_auction_checkout: {
        Args: { p_lot: string; p_payment: string; p_shipping: string }
        Returns: string
      }
      app_auction_control: {
        Args: { p_action: string; p_auction: string }
        Returns: undefined
      }
      app_auction_second_chance: { Args: { p_lot: string }; Returns: undefined }
      app_auction_tick: { Args: { p_auction: string }; Returns: undefined }
      app_brl: { Args: { p_cents: number }; Returns: string }
      app_can_see: { Args: { p_owner: string }; Returns: boolean }
      app_check_restricted: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      app_decide_buy_offer: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      app_delete_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      app_division: {
        Args: { p_birth: string; p_event: string }
        Returns: string
      }
      app_expire_reservations: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      app_is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      app_is_banned: { Args: { p_user: string }; Returns: boolean }
      app_is_loyalty_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      app_is_owner: { Args: Record<PropertyKey, never>; Returns: boolean }
      app_is_restricted: { Args: { p_user: string }; Returns: boolean }
      app_new_friend_code: { Args: Record<PropertyKey, never>; Returns: string }
      app_notify: {
        Args: {
          p_body: string
          p_link: string
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      app_notify_staff: {
        Args: { p_body: string; p_link: string; p_title: string }
        Returns: undefined
      }
      app_order_json: {
        Args: {
          o: Omit<
            Database["public"]["Tables"]["orders"]["Row"],
            Database["public"]["Tables"]["orders"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      app_order_modality: {
        Args: {
          o: Omit<
            Database["public"]["Tables"]["orders"]["Row"],
            Database["public"]["Tables"]["orders"]["ComputedFields"]
          >
        }
        Returns: string
      }
      app_place_order: {
        Args: {
          p_address: Json
          p_delivery: string
          p_items: Json
          p_notes: string
          p_payment: string
        }
        Returns: {
          address: Json | null
          code: string
          cpf: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string
          delivery: string
          id: string
          items: NonNullable<Json>
          notes: string | null
          payment: string
          shipping_cents: number
          status: string
          subtotal_cents: number
          total_cents: number
          tracking_code: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      app_rate_deal: {
        Args: { p_comment: string; p_deal: string; p_stars: number }
        Returns: undefined
      }
      app_register_tournament: {
        Args: { p_deck: string; p_tournament: string }
        Returns: {
          created_at: string
          deck: string | null
          division: string | null
          id: string
          player_name: string
          tournament_id: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "app_registrations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      app_reputation: { Args: { p_user: string }; Returns: Json }
      app_reserve: {
        Args: { p_product: string; p_qty: number }
        Returns: {
          created_at: string
          customer_name: string
          customer_phone: string
          expires_at: string
          id: string
          image: string | null
          price_cents: number
          product_id: string
          product_name: string
          qty: number
          status: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "app_reservations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      app_return_stock: {
        Args: { p_id: string; p_qty: number }
        Returns: undefined
      }
      app_revoke_sanction: { Args: { p_id: string }; Returns: undefined }
      app_sanction: {
        Args: {
          p_days?: number
          p_kind: string
          p_reason: string
          p_user: string
        }
        Returns: {
          created_at: string
          created_by: string | null
          created_by_name: string
          id: string
          kind: string
          reason: string
          revoked_at: string | null
          revoked_by_name: string | null
          until: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "app_sanctions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      app_set_role_by_email: {
        Args: { p_email: string; p_role: string }
        Returns: undefined
      }
      app_setting_on: { Args: { p_key: string }; Returns: boolean }
      app_take_stock: { Args: { p_id: string; p_qty: number }; Returns: Json }
      app_trainer_stats: { Args: { p_user: string }; Returns: Json }
      app_update_loyalty_settings: {
        Args: { p_reason: string; p_rules: Json }
        Returns: Json
      }
      app_update_reservation: {
        Args: { p_id: string; p_status: string }
        Returns: undefined
      }
      apply_event_stock_sales: {
        Args: { _items: Json; _reason?: string }
        Returns: number
      }
      apply_recognized_stock: {
        Args: { _items: Json; _reason?: string }
        Returns: number
      }
      auction_order_reassignable: {
        Args: {
          p_order: Omit<
            Database["public"]["Tables"]["orders"]["Row"],
            Database["public"]["Tables"]["orders"]["ComputedFields"]
          >
        }
        Returns: boolean
      }
      available_stock: { Args: { _card_id: string }; Returns: number }
      award_birthday_points_today: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      backfill_loyalty_points_for_orders: {
        Args: Record<PropertyKey, never>
        Returns: {
          orders_processed: number
          points_credited: number
        }[]
      }
      cancel_public_event_registration: {
        Args: { _event_id: string }
        Returns: Json
      }
      card_reserve_order: {
        Args: { p_expires: string; p_order: string; p_user: string }
        Returns: undefined
      }
      catalog_last_product_additions: {
        Args: Record<PropertyKey, never>
        Returns: {
          last_added_at: string
          product_id: string
          product_table: string
        }[]
      }
      catalog_last_stock_additions: {
        Args: Record<PropertyKey, never>
        Returns: {
          card_name: string
          card_number: string
          collection: string
          last_added_at: string
        }[]
      }
      checkin_event_registration: {
        Args: { _registration_id: string }
        Returns: Json
      }
      claim_my_whatsapp_orders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      clear_event_reserved: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      confirm_card_scanner_batch: {
        Args: { p_id: string; p_rows: Json }
        Returns: Json
      }
      confirm_event_presence: { Args: { _event_id: string }; Returns: Json }
      confirm_order_receipt: { Args: { _order_id: string }; Returns: Json }
      delivery_override_days: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      expire_old_loyalty_points: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      finance_adjust_credit: {
        Args: {
          p_actor: string
          p_amount: number
          p_key: string
          p_reason: string
          p_user: string
        }
        Returns: Json
      }
      finance_assert_admin: { Args: { p_actor: string }; Returns: undefined }
      finance_cancel_item_refund: {
        Args: {
          p_hash: string
          p_item: string
          p_key: string
          p_order: string
          p_quantity: number
          p_reason: string
        }
        Returns: Json
      }
      finance_choose_refund: {
        Args: { p_choice: string; p_hash: string; p_id: string }
        Returns: Json
      }
      finance_create_refund: {
        Args: {
          p_actor: string
          p_amount: number
          p_hash: string
          p_item: string
          p_key: string
          p_order: string
          p_reason: string
        }
        Returns: Json
      }
      finance_refund_action: {
        Args: {
          p_action: string
          p_actor: string
          p_external?: number
          p_hash?: string
          p_id: string
          p_reason: string
          p_reference?: string
        }
        Returns: Json
      }
      finance_release_payment: {
        Args: { p_attempt: string; p_provider_id: string }
        Returns: undefined
      }
      finance_reserve_payment: {
        Args: {
          p_credit: number
          p_key: string
          p_order: string
          p_provider: string
          p_user: string
        }
        Returns: Json
      }
      finance_settle_payment: {
        Args: {
          p_amount: number
          p_attempt: string
          p_currency: string
          p_provider_id: string
        }
        Returns: boolean
      }
      find_user_by_phone: { Args: { _digits: string }; Returns: string }
      fulfillment_apply: {
        Args: {
          p_data: Json
          p_existing?: string
          p_historical?: boolean
          p_ids: string[]
          p_key: string
          p_service?: string
        }
        Returns: Json
      }
      fulfillment_create_service: {
        Args: { p_items: string[]; p_key: string; p_so: Json }
        Returns: Json
      }
      fulfillment_deliver: {
        Args: { p_all: boolean; p_order: string }
        Returns: Json
      }
      fulfillment_group_action: {
        Args: { p_action: string; p_order: string; p_value?: Json }
        Returns: Json
      }
      fulfillment_rebalance: { Args: { p_group: string }; Returns: undefined }
      hand_delivery_fee_cents: { Args: { p: Json }; Returns: number }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_user_purchased: { Args: { _user_id: string }; Returns: boolean }
      hub_confirm_group_pix: {
        Args: {
          p_amount: number
          p_approved_at: string
          p_currency: string
          p_method: string
          p_payment: string
          p_provider_id: string
          p_reference: string
          p_status: string
        }
        Returns: Json
      }
      hub_pix_group_snapshot: { Args: { p_group: string }; Returns: Json }
      hub_prepare_group_pix: { Args: { p_group: string }; Returns: Json }
      hub_recover_group_pix: {
        Args: { p_code: number; p_group: string; p_scheduled_at: string }
        Returns: Json
      }
      hub_save_group_pix: {
        Args: {
          p_amount: number
          p_code: string
          p_currency: string
          p_expires: string
          p_image: string
          p_method: string
          p_payment: string
          p_provider_id: string
          p_reference: string
        }
        Returns: Json
      }
      increment_card_view: { Args: { _card_key: string }; Returns: undefined }
      is_delivery_day_allowed: { Args: { p_day: string }; Returns: boolean }
      mcp_admin_access: { Args: Record<PropertyKey, never>; Returns: boolean }
      mcp_list_customers: {
        Args: { _limit?: number; _offset?: number }
        Returns: {
          created_at: string
          full_name: string
          user_id: string
        }[]
      }
      mcp_update_customer: {
        Args: {
          _birth_date: string
          _full_name: string
          _phone: string
          _user_id: string
          _whatsapp: string
        }
        Returns: Json
      }
      merge_whatsapp_accounts_into: { Args: { _real: string }; Returns: number }
      merge_whatsapp_into_internal: { Args: { _real: string }; Returns: number }
      normalize_br_phone: { Args: { _raw: string }; Returns: string }
      process_checkout_fulfillment_intent: {
        Args: { p_order: string }
        Returns: Json
      }
      product_reserve_order: {
        Args: { p_expires: string; p_order: string; p_user: string }
        Returns: undefined
      }
      public_event_confirmed_count: {
        Args: { _event_id: string }
        Returns: number
      }
      quote_checkout: {
        Args: {
          p_cpf: string
          p_email: string
          p_hash: string
          p_ids: string[]
          p_name: string
          p_quote: string
          p_terms: string
          p_user: string
        }
        Returns: string
      }
      quote_create: {
        Args: {
          p_hash: string
          p_items: Json
          p_name: string
          p_whatsapp: string
        }
        Returns: string
      }
      quote_price: {
        Args: {
          p_actor: string
          p_items: Json
          p_quote: string
          p_send: boolean
        }
        Returns: undefined
      }
      quote_select: {
        Args: { p_hash: string; p_ids: string[]; p_quote: string }
        Returns: undefined
      }
      raffle_expire_reservations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      raffle_join: {
        Args: { _raffle_id: string }
        Returns: {
          entry_code: string
          entry_id: string
        }[]
      }
      raffle_run_draw: {
        Args: { _raffle_id: string; _units?: number }
        Returns: number
      }
      record_mcp_access: {
        Args: { _action: string; _outcome: string }
        Returns: undefined
      }
      register_for_public_event: { Args: { _event_id: string }; Returns: Json }
      save_checkout_fulfillment_intent: {
        Args: {
          p_choice: Json
          p_existing?: string
          p_ids: string[]
          p_order: string
          p_user: string
        }
        Returns: undefined
      }
      set_event_reserved: { Args: { _items: Json }; Returns: number }
      undo_event_checkin: { Args: { _registration_id: string }; Returns: Json }
      user_lifetime_earned: { Args: { _user_id: string }; Returns: number }
      user_points_balance: { Args: { _user_id: string }; Returns: number }
      user_tier: { Args: { _user_id: string }; Returns: string }
      user_tier_multiplier_bp: { Args: { _user_id: string }; Returns: number }
    }
    Enums: {
      app_role: "admin" | "user"
      card_category: "Pokémon" | "Treinador" | "Energia"
      card_condition: "M" | "NM" | "SP" | "MP" | "HP" | "D"
      card_finish:
        | "Normal"
        | "Foil"
        | "Reverse Foil"
        | "Pokebola"
        | "Energia"
        | "Promo"
        | "Ímã"
        | "Shattered Holo"
        | "Illustration Rare"
        | "Ultra Rara"
        | "Black Star Promo"
        | "Double Rare"
        | "Masterball"
        | "Rocket"
        | "Liga"
      card_language:
        | "Português"
        | "Inglês"
        | "Italiano"
        | "Espanhol"
        | "Japonês"
        | "Chinês"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      card_category: ["Pokémon", "Treinador", "Energia"],
      card_condition: ["M", "NM", "SP", "MP", "HP", "D"],
      card_finish: [
        "Normal",
        "Foil",
        "Reverse Foil",
        "Pokebola",
        "Energia",
        "Promo",
        "Ímã",
        "Shattered Holo",
        "Illustration Rare",
        "Ultra Rara",
        "Black Star Promo",
        "Double Rare",
        "Masterball",
        "Rocket",
        "Liga",
      ],
      card_language: [
        "Português",
        "Inglês",
        "Italiano",
        "Espanhol",
        "Japonês",
        "Chinês",
      ],
    },
  },
} as const
