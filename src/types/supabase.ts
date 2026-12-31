export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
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
  public: {
    Tables: {
      achievement_people: {
        Row: {
          achievement_id: string
          id: string
          person_id: string
        }
        Insert: {
          achievement_id: string
          id?: string
          person_id: string
        }
        Update: {
          achievement_id?: string
          id?: string
          person_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "achievement_people_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "achievement_people_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      achievements: {
        Row: {
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          name: string
          owner_id: string | null
          unlocked: string
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          owner_id?: string | null
          unlocked: string
        }
        Update: {
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          unlocked?: string
        }
        Relationships: [
          {
            foreignKeyName: "achievements_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      allowed_attributes: {
        Row: {
          display_style: string
          id: string
          name: string
          roll_type: string | null
          short_code: string
          sort_order: number
          tenant: string
        }
        Insert: {
          display_style: string
          id?: string
          name: string
          roll_type?: string | null
          short_code: string
          sort_order: number
          tenant: string
        }
        Update: {
          display_style?: string
          id?: string
          name?: string
          roll_type?: string | null
          short_code?: string
          sort_order?: number
          tenant?: string
        }
        Relationships: []
      }
      beat_sessions: {
        Row: {
          created_at: string | null
          flow_id: string
          id: string
          interval_minutes: number
          last_activity_at: string
          muted_person_ids: string[]
          owner_id: string | null
          paused_at: string | null
          paused_seconds: number
          started_at: string
        }
        Insert: {
          created_at?: string | null
          flow_id: string
          id?: string
          interval_minutes?: number
          last_activity_at?: string
          muted_person_ids?: string[]
          owner_id?: string | null
          paused_at?: string | null
          paused_seconds?: number
          started_at?: string
        }
        Update: {
          created_at?: string | null
          flow_id?: string
          id?: string
          interval_minutes?: number
          last_activity_at?: string
          muted_person_ids?: string[]
          owner_id?: string | null
          paused_at?: string | null
          paused_seconds?: number
          started_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "beat_sessions_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: true
            referencedRelation: "flows"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "beat_sessions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign: {
        Row: {
          captain: string | null
          created_at: string | null
          crewcount: number | null
          date_day: number | null
          date_legacy: string | null
          date_precision: string | null
          id: string
          name: string
          ship: string | null
          ship_id: string | null
          stamina_reduction: number | null
          timeline_id: string | null
          xp: number | null
        }
        Insert: {
          captain?: string | null
          created_at?: string | null
          crewcount?: number | null
          date_day?: number | null
          date_legacy?: string | null
          date_precision?: string | null
          id?: string
          name: string
          ship?: string | null
          ship_id?: string | null
          stamina_reduction?: number | null
          timeline_id?: string | null
          xp?: number | null
        }
        Update: {
          captain?: string | null
          created_at?: string | null
          crewcount?: number | null
          date_day?: number | null
          date_legacy?: string | null
          date_precision?: string | null
          id?: string
          name?: string
          ship?: string | null
          ship_id?: string | null
          stamina_reduction?: number | null
          timeline_id?: string | null
          xp?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_ship_id_fkey"
            columns: ["ship_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_timeline_id_fkey"
            columns: ["timeline_id"]
            isOneToOne: false
            referencedRelation: "timelines"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_maps: {
        Row: {
          combat_session_id: string
          grid_enabled: boolean
          grid_offset_x: number
          grid_offset_y: number
          grid_size: number
          id: string
          image: string | null
          image_height: number | null
          image_id: string | null
          image_width: number | null
          updated_at: string
        }
        Insert: {
          combat_session_id: string
          grid_enabled?: boolean
          grid_offset_x?: number
          grid_offset_y?: number
          grid_size?: number
          id?: string
          image?: string | null
          image_height?: number | null
          image_id?: string | null
          image_width?: number | null
          updated_at?: string
        }
        Update: {
          combat_session_id?: string
          grid_enabled?: boolean
          grid_offset_x?: number
          grid_offset_y?: number
          grid_size?: number
          id?: string
          image?: string | null
          image_height?: number | null
          image_id?: string | null
          image_width?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "combat_maps_combat_session_id_fkey"
            columns: ["combat_session_id"]
            isOneToOne: true
            referencedRelation: "combat_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_maps_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_sessions: {
        Row: {
          active_combatant_id: string | null
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          place_id: string | null
          round: number
          turn_history: Json
        }
        Insert: {
          active_combatant_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          place_id?: string | null
          round?: number
          turn_history?: Json
        }
        Update: {
          active_combatant_id?: string | null
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          place_id?: string | null
          round?: number
          turn_history?: Json
        }
        Relationships: [
          {
            foreignKeyName: "combat_sessions_active_combatant_id_fkey"
            columns: ["active_combatant_id"]
            isOneToOne: false
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combat_sessions_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      combat_states: {
        Row: {
          id: string
          name: string
          tenant: string
        }
        Insert: {
          id?: string
          name: string
          tenant: string
        }
        Update: {
          id?: string
          name?: string
          tenant?: string
        }
        Relationships: []
      }
      combat_tokens: {
        Row: {
          combatant_id: string
          updated_at: string
          x: number
          y: number
        }
        Insert: {
          combatant_id: string
          updated_at?: string
          x: number
          y: number
        }
        Update: {
          combatant_id?: string
          updated_at?: string
          x?: number
          y?: number
        }
        Relationships: [
          {
            foreignKeyName: "combat_tokens_combatant_id_fkey"
            columns: ["combatant_id"]
            isOneToOne: true
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
        ]
      }
      combatant_attributes: {
        Row: {
          combatant_id: string
          current: number
          id: string
          max: number
          type: string
        }
        Insert: {
          combatant_id: string
          current: number
          id?: string
          max: number
          type: string
        }
        Update: {
          combatant_id?: string
          current?: number
          id?: string
          max?: number
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "combatant_attributes_combatant_id_fkey"
            columns: ["combatant_id"]
            isOneToOne: false
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
        ]
      }
      combatant_states: {
        Row: {
          combatant_id: string
          id: string
          state: string
        }
        Insert: {
          combatant_id: string
          id?: string
          state: string
        }
        Update: {
          combatant_id?: string
          id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "combatant_states_combatant_id_fkey"
            columns: ["combatant_id"]
            isOneToOne: false
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
        ]
      }
      combatants: {
        Row: {
          active: boolean | null
          combat_session_id: string
          enemy_id: string | null
          has_acted: boolean
          id: string
          initiative: number | null
          name: string | null
          person_id: string | null
          stats: Json | null
        }
        Insert: {
          active?: boolean | null
          combat_session_id: string
          enemy_id?: string | null
          has_acted?: boolean
          id?: string
          initiative?: number | null
          name?: string | null
          person_id?: string | null
          stats?: Json | null
        }
        Update: {
          active?: boolean | null
          combat_session_id?: string
          enemy_id?: string | null
          has_acted?: boolean
          id?: string
          initiative?: number | null
          name?: string | null
          person_id?: string | null
          stats?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "combatants_combat_session_id_fkey"
            columns: ["combat_session_id"]
            isOneToOne: false
            referencedRelation: "combat_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combatants_enemy_id_fkey"
            columns: ["enemy_id"]
            isOneToOne: false
            referencedRelation: "enemies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "combatants_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      document_access: {
        Row: {
          created_at: string | null
          entity_id: string
          entity_type: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_access_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      enemies: {
        Row: {
          category: string | null
          created_at: string
          id: string
          image: string | null
          modified_at: string
          name: string
          owner_id: string | null
          parent_id: string | null
          stats: Json
          status: Database["public"]["Enums"]["entity_status"]
        }
        Insert: {
          category?: string | null
          created_at?: string
          id?: string
          image?: string | null
          modified_at?: string
          name: string
          owner_id?: string | null
          parent_id?: string | null
          stats?: Json
          status?: Database["public"]["Enums"]["entity_status"]
        }
        Update: {
          category?: string | null
          created_at?: string
          id?: string
          image?: string | null
          modified_at?: string
          name?: string
          owner_id?: string | null
          parent_id?: string | null
          stats?: Json
          status?: Database["public"]["Enums"]["entity_status"]
        }
        Relationships: [
          {
            foreignKeyName: "enemies_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enemies_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "enemies"
            referencedColumns: ["id"]
          },
        ]
      }
      flow_items: {
        Row: {
          entity_id: string
          flow_id: string
          id: string
          sort_order: number
          type: Database["public"]["Enums"]["flow_item_type"]
        }
        Insert: {
          entity_id: string
          flow_id: string
          id?: string
          sort_order: number
          type: Database["public"]["Enums"]["flow_item_type"]
        }
        Update: {
          entity_id?: string
          flow_id?: string
          id?: string
          sort_order?: number
          type?: Database["public"]["Enums"]["flow_item_type"]
        }
        Relationships: [
          {
            foreignKeyName: "flow_items_flow_id_fkey"
            columns: ["flow_id"]
            isOneToOne: false
            referencedRelation: "flows"
            referencedColumns: ["id"]
          },
        ]
      }
      flows: {
        Row: {
          created_at: string | null
          date: string
          id: string
          owner_id: string | null
          title: string | null
        }
        Insert: {
          created_at?: string | null
          date: string
          id?: string
          owner_id?: string | null
          title?: string | null
        }
        Update: {
          created_at?: string | null
          date?: string
          id?: string
          owner_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flows_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      historic_events: {
        Row: {
          content: string
          created_at: string | null
          date_day: number | null
          date_legacy: string | null
          date_precision: string | null
          id: string
          modified_at: string | null
          owner_id: string | null
          timeline_id: string
          type: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          date_day?: number | null
          date_legacy?: string | null
          date_precision?: string | null
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          timeline_id: string
          type?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          date_day?: number | null
          date_legacy?: string | null
          date_precision?: string | null
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          timeline_id?: string
          type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historic_events_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historic_events_timeline_id_fkey"
            columns: ["timeline_id"]
            isOneToOne: false
            referencedRelation: "timelines"
            referencedColumns: ["id"]
          },
        ]
      }
      hit_locations: {
        Row: {
          id: string
          location_name: string
          roll_value: number
          tenant: string
        }
        Insert: {
          id?: string
          location_name: string
          roll_value: number
          tenant: string
        }
        Update: {
          id?: string
          location_name?: string
          roll_value?: number
          tenant?: string
        }
        Relationships: []
      }
      image_links: {
        Row: {
          created_at: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["image_entity_type"]
          id: string
          image_id: string
          role: Database["public"]["Enums"]["image_link_role"]
          sort_order: number
        }
        Insert: {
          created_at?: string
          entity_id: string
          entity_type: Database["public"]["Enums"]["image_entity_type"]
          id?: string
          image_id: string
          role?: Database["public"]["Enums"]["image_link_role"]
          sort_order?: number
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_type?: Database["public"]["Enums"]["image_entity_type"]
          id?: string
          image_id?: string
          role?: Database["public"]["Enums"]["image_link_role"]
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "image_links_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
        ]
      }
      image_map_settings: {
        Row: {
          grid_enabled: boolean
          grid_offset_x: number
          grid_offset_y: number
          grid_size: number
          image_id: string
          updated_at: string
        }
        Insert: {
          grid_enabled?: boolean
          grid_offset_x?: number
          grid_offset_y?: number
          grid_size?: number
          image_id: string
          updated_at?: string
        }
        Update: {
          grid_enabled?: boolean
          grid_offset_x?: number
          grid_offset_y?: number
          grid_size?: number
          image_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "image_map_settings_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: true
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
        ]
      }
      images: {
        Row: {
          alt_text: string | null
          bytes: number | null
          caption: string | null
          created_at: string
          credit: string | null
          height: number | null
          id: string
          in_game_day: number | null
          in_game_precision: string | null
          kind: Database["public"]["Enums"]["image_kind"]
          mime: string | null
          modified_at: string
          owner_id: string | null
          sha256: string | null
          storage_path: string
          width: number | null
        }
        Insert: {
          alt_text?: string | null
          bytes?: number | null
          caption?: string | null
          created_at?: string
          credit?: string | null
          height?: number | null
          id?: string
          in_game_day?: number | null
          in_game_precision?: string | null
          kind?: Database["public"]["Enums"]["image_kind"]
          mime?: string | null
          modified_at?: string
          owner_id?: string | null
          sha256?: string | null
          storage_path: string
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          bytes?: number | null
          caption?: string | null
          created_at?: string
          credit?: string | null
          height?: number | null
          id?: string
          in_game_day?: number | null
          in_game_precision?: string | null
          kind?: Database["public"]["Enums"]["image_kind"]
          mime?: string | null
          modified_at?: string
          owner_id?: string | null
          sha256?: string | null
          storage_path?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "images_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      info_boxes: {
        Row: {
          content: string
          created_at: string | null
          entity_id: string
          entity_type: string
          id: string
          modified_at: string | null
          owner_id: string | null
          type: Database["public"]["Enums"]["info_type"]
        }
        Insert: {
          content: string
          created_at?: string | null
          entity_id: string
          entity_type: string
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          type: Database["public"]["Enums"]["info_type"]
        }
        Update: {
          content?: string
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          type?: Database["public"]["Enums"]["info_type"]
        }
        Relationships: [
          {
            foreignKeyName: "info_boxes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory: {
        Row: {
          amount: number
          character: string | null
          created_at: string | null
          id: string
          name: string
          owner_id: string | null
        }
        Insert: {
          amount: number
          character?: string | null
          created_at?: string | null
          id?: string
          name: string
          owner_id?: string | null
        }
        Update: {
          amount?: number
          character?: string | null
          created_at?: string | null
          id?: string
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_clients: {
        Row: {
          client_id: string
          created_at: string
          metadata: Json
        }
        Insert: {
          client_id: string
          created_at?: string
          metadata: Json
        }
        Update: {
          client_id?: string
          created_at?: string
          metadata?: Json
        }
        Relationships: []
      }
      mcp_grants: {
        Row: {
          approved_by: string
          client_id: string
          client_name: string | null
          created_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
        }
        Insert: {
          approved_by: string
          client_id: string
          client_name?: string | null
          created_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Update: {
          approved_by?: string
          client_id?: string
          client_name?: string | null
          created_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mcp_grants_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mcp_grants_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "mcp_clients"
            referencedColumns: ["client_id"]
          },
        ]
      }
      mcp_tokens: {
        Row: {
          created_at: string
          expires_at: string
          grant_id: string
          kind: string
          token_hash: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          expires_at: string
          grant_id: string
          kind: string
          token_hash: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          expires_at?: string
          grant_id?: string
          kind?: string
          token_hash?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mcp_tokens_grant_id_fkey"
            columns: ["grant_id"]
            isOneToOne: false
            referencedRelation: "mcp_grants"
            referencedColumns: ["id"]
          },
        ]
      }
      mentions: {
        Row: {
          created_at: string | null
          entity_id: string
          entity_type: string
          field: string
          id: string
          source_id: string
          source_type: string
        }
        Insert: {
          created_at?: string | null
          entity_id: string
          entity_type: string
          field: string
          id?: string
          source_id: string
          source_type: string
        }
        Update: {
          created_at?: string | null
          entity_id?: string
          entity_type?: string
          field?: string
          id?: string
          source_id?: string
          source_type?: string
        }
        Relationships: []
      }
      notes: {
        Row: {
          category: string | null
          content: string | null
          created_at: string | null
          id: string
          modified_at: string | null
          owner_id: string | null
          title: string | null
        }
        Insert: {
          category?: string | null
          content?: string | null
          created_at?: string | null
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          title?: string | null
        }
        Update: {
          category?: string | null
          content?: string | null
          created_at?: string | null
          id?: string
          modified_at?: string | null
          owner_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      people: {
        Row: {
          banner: string | null
          birth_day: number | null
          birth_precision: string | null
          birthday_legacy: string | null
          birthyear_legacy: number | null
          combat_stats: Json | null
          created_at: string | null
          culture: string | null
          death_day: number | null
          death_precision: string | null
          deathday_legacy: string | null
          height: number | null
          id: string
          image: string | null
          location_id: string | null
          name: string
          owner_id: string | null
          pc: boolean | null
          profession: string | null
          race: string | null
          status: Database["public"]["Enums"]["entity_status"]
          title: string | null
          xp: number | null
          xp_spent: number | null
        }
        Insert: {
          banner?: string | null
          birth_day?: number | null
          birth_precision?: string | null
          birthday_legacy?: string | null
          birthyear_legacy?: number | null
          combat_stats?: Json | null
          created_at?: string | null
          culture?: string | null
          death_day?: number | null
          death_precision?: string | null
          deathday_legacy?: string | null
          height?: number | null
          id?: string
          image?: string | null
          location_id?: string | null
          name: string
          owner_id?: string | null
          pc?: boolean | null
          profession?: string | null
          race?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          title?: string | null
          xp?: number | null
          xp_spent?: number | null
        }
        Update: {
          banner?: string | null
          birth_day?: number | null
          birth_precision?: string | null
          birthday_legacy?: string | null
          birthyear_legacy?: number | null
          combat_stats?: Json | null
          created_at?: string | null
          culture?: string | null
          death_day?: number | null
          death_precision?: string | null
          deathday_legacy?: string | null
          height?: number | null
          id?: string
          image?: string | null
          location_id?: string | null
          name?: string
          owner_id?: string | null
          pc?: boolean | null
          profession?: string | null
          race?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          title?: string | null
          xp?: number | null
          xp_spent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "people_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "people_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      person_advantages: {
        Row: {
          details: string | null
          id: string
          level: string | null
          person_id: string
          rule_id: string
        }
        Insert: {
          details?: string | null
          id?: string
          level?: string | null
          person_id: string
          rule_id: string
        }
        Update: {
          details?: string | null
          id?: string
          level?: string | null
          person_id?: string
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_advantages_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_advantages_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_attributes: {
        Row: {
          current: number
          id: string
          max: number
          person_id: string
          type: string
        }
        Insert: {
          current: number
          id?: string
          max: number
          person_id: string
          type: string
        }
        Update: {
          current?: number
          id?: string
          max?: number
          person_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_attributes_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      person_cantrips: {
        Row: {
          id: string
          person_id: string
          rule_id: string
          value: number
        }
        Insert: {
          id?: string
          person_id: string
          rule_id: string
          value: number
        }
        Update: {
          id?: string
          person_id?: string
          rule_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "person_cantrips_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_cantrips_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_disadvantages: {
        Row: {
          details: string | null
          id: string
          level: string | null
          person_id: string
          rule_id: string
        }
        Insert: {
          details?: string | null
          id?: string
          level?: string | null
          person_id: string
          rule_id: string
        }
        Update: {
          details?: string | null
          id?: string
          level?: string | null
          person_id?: string
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_disadvantages_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_disadvantages_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_feats: {
        Row: {
          details: string | null
          id: string
          level: string | null
          person_id: string
          rule_id: string
        }
        Insert: {
          details?: string | null
          id?: string
          level?: string | null
          person_id: string
          rule_id: string
        }
        Update: {
          details?: string | null
          id?: string
          level?: string | null
          person_id?: string
          rule_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_feats_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_feats_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_liturgies: {
        Row: {
          id: string
          person_id: string
          rule_id: string
          value: number
        }
        Insert: {
          id?: string
          person_id: string
          rule_id: string
          value: number
        }
        Update: {
          id?: string
          person_id?: string
          rule_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "person_liturgies_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_liturgies_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_relationships: {
        Row: {
          id: string
          person_id: string
          related_person_id: string
          relationship_type: string
        }
        Insert: {
          id?: string
          person_id: string
          related_person_id: string
          relationship_type: string
        }
        Update: {
          id?: string
          person_id?: string
          related_person_id?: string
          relationship_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_relationships_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_relationships_related_person_id_fkey"
            columns: ["related_person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      person_skills: {
        Row: {
          id: string
          person_id: string
          rule_id: string
          value: number
        }
        Insert: {
          id?: string
          person_id: string
          rule_id: string
          value: number
        }
        Update: {
          id?: string
          person_id?: string
          rule_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "person_skills_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_skills_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_spells: {
        Row: {
          id: string
          person_id: string
          rule_id: string
          value: number
        }
        Insert: {
          id?: string
          person_id: string
          rule_id: string
          value: number
        }
        Update: {
          id?: string
          person_id?: string
          rule_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "person_spells_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "person_spells_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "rules"
            referencedColumns: ["id"]
          },
        ]
      }
      person_tags: {
        Row: {
          id: string
          person_id: string
          tag: string
        }
        Insert: {
          id?: string
          person_id: string
          tag: string
        }
        Update: {
          id?: string
          person_id?: string
          tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "person_tags_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
        ]
      }
      places: {
        Row: {
          created_at: string | null
          id: string
          image: string | null
          inhabitants: string | null
          name: string
          owner_id: string | null
          parent_id: string | null
          status: Database["public"]["Enums"]["entity_status"]
          type: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          image?: string | null
          inhabitants?: string | null
          name: string
          owner_id?: string | null
          parent_id?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          type: string
        }
        Update: {
          created_at?: string | null
          id?: string
          image?: string | null
          inhabitants?: string | null
          name?: string
          owner_id?: string | null
          parent_id?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "places_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "places_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      project_milestones: {
        Row: {
          description: string | null
          id: string
          project_id: string
          required_points: number
          sort_order: number | null
        }
        Insert: {
          description?: string | null
          id?: string
          project_id: string
          required_points: number
          sort_order?: number | null
        }
        Update: {
          description?: string | null
          id?: string
          project_id?: string
          required_points?: number
          sort_order?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_milestones_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_requirements: {
        Row: {
          current_points: number | null
          id: string
          project_id: string
          required_points: number
          skill: string
          sort_order: number | null
          threshold: number
        }
        Insert: {
          current_points?: number | null
          id?: string
          project_id: string
          required_points: number
          skill: string
          sort_order?: number | null
          threshold: number
        }
        Update: {
          current_points?: number | null
          id?: string
          project_id?: string
          required_points?: number
          skill?: string
          sort_order?: number | null
          threshold?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_requirements_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          benefit: string | null
          created_at: string | null
          id: string
          interval: string | null
          name: string
          owner_id: string | null
        }
        Insert: {
          benefit?: string | null
          created_at?: string | null
          id?: string
          interval?: string | null
          name: string
          owner_id?: string | null
        }
        Update: {
          benefit?: string | null
          created_at?: string | null
          id?: string
          interval?: string | null
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      quests: {
        Row: {
          completed: boolean | null
          created_at: string | null
          description: string | null
          id: string
          name: string
          owner_id: string | null
          parent_id: string | null
          status: Database["public"]["Enums"]["entity_status"]
          type: string
        }
        Insert: {
          completed?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          owner_id?: string | null
          parent_id?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          type: string
        }
        Update: {
          completed?: boolean | null
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          owner_id?: string | null
          parent_id?: string | null
          status?: Database["public"]["Enums"]["entity_status"]
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "quests_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      rolls: {
        Row: {
          attribute: number | null
          attributes: number[] | null
          combatant_id: string | null
          confirmation: number | null
          created_at: string | null
          damage_applied: number | null
          damage_status: string | null
          dice_rolls: number[] | null
          dice_type: string | null
          hit_location: string | null
          id: string
          modifier: number | null
          name: string | null
          owner_id: string | null
          roll: number | null
          rolls: number[] | null
          skill_points: number | null
          target_combatant_id: string | null
          type: Database["public"]["Enums"]["roll_type"]
        }
        Insert: {
          attribute?: number | null
          attributes?: number[] | null
          combatant_id?: string | null
          confirmation?: number | null
          created_at?: string | null
          damage_applied?: number | null
          damage_status?: string | null
          dice_rolls?: number[] | null
          dice_type?: string | null
          hit_location?: string | null
          id?: string
          modifier?: number | null
          name?: string | null
          owner_id?: string | null
          roll?: number | null
          rolls?: number[] | null
          skill_points?: number | null
          target_combatant_id?: string | null
          type: Database["public"]["Enums"]["roll_type"]
        }
        Update: {
          attribute?: number | null
          attributes?: number[] | null
          combatant_id?: string | null
          confirmation?: number | null
          created_at?: string | null
          damage_applied?: number | null
          damage_status?: string | null
          dice_rolls?: number[] | null
          dice_type?: string | null
          hit_location?: string | null
          id?: string
          modifier?: number | null
          name?: string | null
          owner_id?: string | null
          roll?: number | null
          rolls?: number[] | null
          skill_points?: number | null
          target_combatant_id?: string | null
          type?: Database["public"]["Enums"]["roll_type"]
        }
        Relationships: [
          {
            foreignKeyName: "rolls_combatant_id_fkey"
            columns: ["combatant_id"]
            isOneToOne: false
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rolls_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rolls_target_combatant_id_fkey"
            columns: ["target_combatant_id"]
            isOneToOne: false
            referencedRelation: "combatants"
            referencedColumns: ["id"]
          },
        ]
      }
      rules: {
        Row: {
          category: Database["public"]["Enums"]["rule_category"]
          created_at: string | null
          description: string | null
          id: string
          is_custom: boolean | null
          is_static: boolean | null
          metadata: Json | null
          name: string
        }
        Insert: {
          category: Database["public"]["Enums"]["rule_category"]
          created_at?: string | null
          description?: string | null
          id?: string
          is_custom?: boolean | null
          is_static?: boolean | null
          metadata?: Json | null
          name: string
        }
        Update: {
          category?: Database["public"]["Enums"]["rule_category"]
          created_at?: string | null
          description?: string | null
          id?: string
          is_custom?: boolean | null
          is_static?: boolean | null
          metadata?: Json | null
          name?: string
        }
        Relationships: []
      }
      rules_config: {
        Row: {
          addable_rule_types: Json
          combat_roll_rules: Json
          edition: number
          enemy_schema: Json | null
          health_thresholds: Json
          id: string
          tenant: string
        }
        Insert: {
          addable_rule_types: Json
          combat_roll_rules?: Json
          edition: number
          enemy_schema?: Json | null
          health_thresholds?: Json
          id?: string
          tenant: string
        }
        Update: {
          addable_rule_types?: Json
          combat_roll_rules?: Json
          edition?: number
          enemy_schema?: Json | null
          health_thresholds?: Json
          id?: string
          tenant?: string
        }
        Relationships: []
      }
      scene_people: {
        Row: {
          id: string
          person_id: string
          scene_id: string
        }
        Insert: {
          id?: string
          person_id: string
          scene_id: string
        }
        Update: {
          id?: string
          person_id?: string
          scene_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "scene_people_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scene_people_scene_id_fkey"
            columns: ["scene_id"]
            isOneToOne: false
            referencedRelation: "scenes"
            referencedColumns: ["id"]
          },
        ]
      }
      scenes: {
        Row: {
          caption: string | null
          created_at: string | null
          id: string
          image: string
          owner_id: string | null
        }
        Insert: {
          caption?: string | null
          created_at?: string | null
          id?: string
          image?: string
          owner_id?: string | null
        }
        Update: {
          caption?: string | null
          created_at?: string | null
          id?: string
          image?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scenes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      spotify_connections: {
        Row: {
          refresh_token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          refresh_token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          refresh_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "spotify_connections_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      story_beats: {
        Row: {
          active_seconds: number
          created_at: string | null
          id: string
          kind: string | null
          person_id: string
          session_id: string
        }
        Insert: {
          active_seconds: number
          created_at?: string | null
          id?: string
          kind?: string | null
          person_id: string
          session_id: string
        }
        Update: {
          active_seconds?: number
          created_at?: string | null
          id?: string
          kind?: string | null
          person_id?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "story_beats_person_id_fkey"
            columns: ["person_id"]
            isOneToOne: false
            referencedRelation: "people"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "story_beats_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "beat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      timelines: {
        Row: {
          created_at: string | null
          id: string
          name: string
          owner_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          name: string
          owner_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          name?: string
          owner_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "timelines_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["user_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          created_at: string | null
          firebase_uid: string | null
          id: string
          name: string
          text_size: number
          view_ancestry: boolean | null
          view_banner: boolean | null
          view_location: boolean | null
          view_name: boolean | null
          view_stats: boolean
          view_title: boolean | null
        }
        Insert: {
          created_at?: string | null
          firebase_uid?: string | null
          id: string
          name: string
          text_size?: number
          view_ancestry?: boolean | null
          view_banner?: boolean | null
          view_location?: boolean | null
          view_name?: boolean | null
          view_stats?: boolean
          view_title?: boolean | null
        }
        Update: {
          created_at?: string | null
          firebase_uid?: string | null
          id?: string
          name?: string
          text_size?: number
          view_ancestry?: boolean | null
          view_banner?: boolean | null
          view_location?: boolean | null
          view_name?: boolean | null
          view_stats?: boolean
          view_title?: boolean | null
        }
        Relationships: []
      }
    }
    Views: {
      entity_display_images: {
        Row: {
          entity_id: string | null
          entity_type: Database["public"]["Enums"]["image_entity_type"] | null
          height: number | null
          image_id: string | null
          role: Database["public"]["Enums"]["image_link_role"] | null
          storage_path: string | null
          width: number | null
        }
        Relationships: [
          {
            foreignKeyName: "image_links_image_id_fkey"
            columns: ["image_id"]
            isOneToOne: false
            referencedRelation: "images"
            referencedColumns: ["id"]
          },
        ]
      }
      revealed_enemies: {
        Row: {
          category: string | null
          id: string | null
          image_path: string | null
          name: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_enemy_combatants: {
        Args: {
          p_attributes: Json
          p_enemy_id: string
          p_initiatives: number[]
          p_name: string
          p_positions?: Json
          p_session_id: string
          p_stats: Json
        }
        Returns: string[]
      }
      apply_damage: {
        Args: { p_damage: number; p_roll_id: string }
        Returns: undefined
      }
      approve_mcp_grant: {
        Args: { p_client_id: string; p_client_name: string }
        Returns: string
      }
      assistant_column_values: { Args: { p_table: string }; Returns: Json }
      assistant_schema: { Args: never; Returns: Json }
      backfill_person_pool_copies: { Args: never; Returns: number }
      beat_session_active_seconds: {
        Args: {
          p_at: string
          s: Database["public"]["Tables"]["beat_sessions"]["Row"]
        }
        Returns: number
      }
      combat_roll_rule_valid: { Args: { rule: Json }; Returns: boolean }
      copy_entity_access_to_image: {
        Args: { p_entity_id: string; p_entity_type: string; p_image_id: string }
        Returns: undefined
      }
      create_person_with_stats: {
        Args: {
          p_attributes?: Json
          p_combat_stats?: Json
          p_feat_ids?: string[]
          p_feat_refs?: Json
          p_infos?: Json
          p_name: string
          p_rule_names?: Json
          p_status?: Database["public"]["Enums"]["entity_status"]
        }
        Returns: string
      }
      current_user_id: { Args: never; Returns: string }
      delete_rule: { Args: { p_rule_id: string }; Returns: boolean }
      delete_enemy: {
        Args: {
          p_base_stats?: Json
          p_flatten?: boolean
          p_id: string
          p_variants?: Json
        }
        Returns: undefined
      }
      discard_draft: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: undefined
      }
      entity_owner_id: {
        Args: {
          p_id: string
          p_type: Database["public"]["Enums"]["image_entity_type"]
        }
        Returns: string
      }
      entity_visible: {
        Args: {
          p_id: string
          p_type: Database["public"]["Enums"]["image_entity_type"]
        }
        Returns: boolean
      }
      image_displayed_elsewhere: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_image_id: string
          p_user: string
        }
        Returns: boolean
      }
      image_usages: {
        Args: { p_image_id: string }
        Returns: {
          entity_id: string
          entity_type: string
          role: string
        }[]
      }
      inverse_relationship: { Args: { p_type: string }; Returns: string }
      is_assistant: { Args: never; Returns: boolean }
      is_entity_owner: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: boolean
      }
      is_gm: { Args: never; Returns: boolean }
      is_own_draft: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: boolean
      }
      log_story_beat: {
        Args: { p_kind?: string; p_person_id: string; p_session_id: string }
        Returns: {
          active_seconds: number
          created_at: string | null
          id: string
          kind: string | null
          person_id: string
          session_id: string
        }
        SetofOptions: {
          from: "*"
          to: "story_beats"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      may_update_entity: {
        Args: {
          p_id: string
          p_type: Database["public"]["Enums"]["image_entity_type"]
        }
        Returns: boolean
      }
      may_write_image_link: {
        Args: {
          p_id: string
          p_image_id: string
          p_role: Database["public"]["Enums"]["image_link_role"]
          p_type: Database["public"]["Enums"]["image_entity_type"]
        }
        Returns: boolean
      }
      mention_source_visible: {
        Args: { p_source_id: string; p_source_type: string }
        Returns: boolean
      }
      mention_targets_exist: {
        Args: { p_refs: Json }
        Returns: {
          entity_id: string
          entity_type: string
        }[]
      }
      migrate_legacy_images: { Args: never; Returns: undefined }
      next_turn: { Args: { p_session_id: string }; Returns: undefined }
      previous_turn: { Args: { p_session_id: string }; Returns: undefined }
      publish_draft: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: undefined
      }
      rule_usage: { Args: { p_rule_id: string }; Returns: Json }
      restart_turns: { Args: { p_session_id: string }; Returns: undefined }
      save_project: {
        Args: {
          p_id: string
          p_milestones?: Json
          p_project: Json
          p_requirements?: Json
        }
        Returns: string
      }
      search_images: {
        Args: {
          p_display_first?: boolean
          p_kinds?: Database["public"]["Enums"]["image_kind"][]
          p_limit?: number
          p_offset?: number
          p_shared?: boolean
          p_sort?: string
          p_tags?: Json
          p_untagged?: boolean
        }
        Returns: {
          alt_text: string
          caption: string
          created_at: string
          credit: string
          height: number
          id: string
          in_game_day: number
          in_game_precision: string
          kind: Database["public"]["Enums"]["image_kind"]
          links: Json
          owner_id: string
          shared: boolean
          storage_path: string
          width: number
        }[]
      }
      set_display_image: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_image_id: string
          p_role: string
        }
        Returns: undefined
      }
      set_entity_access: {
        Args: {
          p_entity_id: string
          p_entity_type: string
          p_user_ids: string[]
        }
        Returns: string[]
      }
      start_beat_session: {
        Args: { p_flow_id: string; p_interval_minutes?: number }
        Returns: {
          created_at: string | null
          flow_id: string
          id: string
          interval_minutes: number
          last_activity_at: string
          muted_person_ids: string[]
          owner_id: string | null
          paused_at: string | null
          paused_seconds: number
          started_at: string
        }
        SetofOptions: {
          from: "*"
          to: "beat_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      stop_beat_session: { Args: { p_session_id: string }; Returns: undefined }
      stop_idle_beat_session: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      the_eighth_enemy_schema: { Args: never; Returns: Json }
    }
    Enums: {
      entity_status: "draft" | "published"
      flow_item_type: "person" | "place" | "quest" | "note"
      image_entity_type:
        | "person"
        | "place"
        | "quest"
        | "note"
        | "enemy"
        | "achievement"
        | "historic_event"
      image_kind:
        | "scene"
        | "portrait"
        | "banner"
        | "location"
        | "combat_map"
        | "icon"
        | "other"
      image_link_role:
        | "depicts"
        | "portrait"
        | "banner"
        | "cover"
        | "icon"
        | "map"
      info_type:
        | "appearance"
        | "background"
        | "note"
        | "character"
        | "goals"
        | "reward"
      roll_type:
        | "attribute"
        | "skill"
        | "skill5"
        | "damage"
        | "dice"
        | "attack"
        | "parry"
      rule_category:
        | "advantage"
        | "disadvantage"
        | "feat"
        | "skill"
        | "spell"
        | "cantrip"
        | "liturgy"
      user_role: "observer" | "player" | "co_gm" | "gm" | "assistant"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      entity_status: ["draft", "published"],
      flow_item_type: ["person", "place", "quest", "note"],
      image_entity_type: [
        "person",
        "place",
        "quest",
        "note",
        "enemy",
        "achievement",
        "historic_event",
      ],
      image_kind: [
        "scene",
        "portrait",
        "banner",
        "location",
        "combat_map",
        "icon",
        "other",
      ],
      image_link_role: [
        "depicts",
        "portrait",
        "banner",
        "cover",
        "icon",
        "map",
      ],
      info_type: [
        "appearance",
        "background",
        "note",
        "character",
        "goals",
        "reward",
      ],
      roll_type: [
        "attribute",
        "skill",
        "skill5",
        "damage",
        "dice",
        "attack",
        "parry",
      ],
      rule_category: [
        "advantage",
        "disadvantage",
        "feat",
        "skill",
        "spell",
        "cantrip",
        "liturgy",
      ],
      user_role: ["observer", "player", "co_gm", "gm", "assistant"],
    },
  },
} as const

