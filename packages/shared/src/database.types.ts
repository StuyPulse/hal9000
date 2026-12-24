export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.17";
  };
  public: {
    Tables: {
      assignment_clear_snapshots: {
        Row: {
          actor_user_id: string;
          created_at: string;
          event_id: string;
          id: string;
          objective_assignments: NonNullable<Json>;
          organization_id: string;
          prescout_assignments: NonNullable<Json>;
          restored_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id: string;
          created_at?: string;
          event_id: string;
          id?: string;
          objective_assignments?: NonNullable<Json>;
          organization_id: string;
          prescout_assignments?: NonNullable<Json>;
          restored_at?: string | null;
        };
        Update: {
          actor_user_id?: string;
          created_at?: string;
          event_id?: string;
          id?: string;
          objective_assignments?: NonNullable<Json>;
          organization_id?: string;
          prescout_assignments?: NonNullable<Json>;
          restored_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "assignment_clear_snapshots_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignment_clear_snapshots_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assignment_clear_snapshots_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      authorized_emails: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string;
        };
        Relationships: [];
      };
      breakage_slack_notifications: {
        Row: {
          created_at: string;
          delivered_at: string | null;
          entry_id: string;
          failure: string | null;
          id: string;
          payload: NonNullable<Json>;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delivered_at?: string | null;
          entry_id: string;
          failure?: string | null;
          id?: string;
          payload: NonNullable<Json>;
          status?: string;
        };
        Update: {
          created_at?: string;
          delivered_at?: string | null;
          entry_id?: string;
          failure?: string | null;
          id?: string;
          payload?: NonNullable<Json>;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "breakage_slack_notifications_entry_id_fkey";
            columns: ["entry_id"];
            isOneToOne: true;
            referencedRelation: "scouting_entries";
            referencedColumns: ["id"];
          },
        ];
      };
      content_reports: {
        Row: {
          created_at: string;
          details: string;
          event_id: string;
          id: string;
          organization_id: string;
          reason: string;
          reporter_id: string;
          resolution: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          target_id: string | null;
          target_kind: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details: string;
          event_id: string;
          id: string;
          organization_id: string;
          reason: string;
          reporter_id: string;
          resolution?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          target_id?: string | null;
          target_kind: string;
        };
        Update: {
          created_at?: string;
          details?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          reason?: string;
          reporter_id?: string;
          resolution?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          target_id?: string | null;
          target_kind?: string;
        };
        Relationships: [
          {
            foreignKeyName: "content_reports_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reports_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      event_global_documents: {
        Row: {
          created_at: string;
          document_url: string;
          event_id: string;
          organization_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          document_url: string;
          event_id: string;
          organization_id: string;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          created_at?: string;
          document_url?: string;
          event_id?: string;
          organization_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_global_documents_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: true;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_global_documents_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_global_documents_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      event_teams: {
        Row: {
          created_at: string;
          drivetrain_type: string | null;
          event_id: string;
          is_manual: boolean;
          shooter_type: string | null;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          drivetrain_type?: string | null;
          event_id: string;
          is_manual?: boolean;
          shooter_type?: string | null;
          team_id: string;
        };
        Update: {
          created_at?: string;
          drivetrain_type?: string | null;
          event_id?: string;
          is_manual?: boolean;
          shooter_type?: string | null;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_teams_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_teams_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          created_at: string;
          ends_at: string | null;
          event_key: string;
          id: string;
          is_manual: boolean;
          name: string;
          organization_id: string;
          starts_at: string | null;
          status: Database["public"]["Enums"]["event_status"];
          tba_etag: string | null;
          tba_last_live_synced_at: string | null;
          tba_last_synced_at: string | null;
          tba_live_matches_etag: string | null;
          tba_live_sync_started_at: string | null;
          tba_matches_etag: string | null;
          tba_practice_matches_etag: string | null;
          tba_team_remaps: Json | null;
          tba_team_remaps_etag: string | null;
          tba_teams_etag: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          ends_at?: string | null;
          event_key: string;
          id?: string;
          is_manual?: boolean;
          name: string;
          organization_id: string;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["event_status"];
          tba_etag?: string | null;
          tba_last_live_synced_at?: string | null;
          tba_last_synced_at?: string | null;
          tba_live_matches_etag?: string | null;
          tba_live_sync_started_at?: string | null;
          tba_matches_etag?: string | null;
          tba_practice_matches_etag?: string | null;
          tba_team_remaps?: Json | null;
          tba_team_remaps_etag?: string | null;
          tba_teams_etag?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          ends_at?: string | null;
          event_key?: string;
          id?: string;
          is_manual?: boolean;
          name?: string;
          organization_id?: string;
          starts_at?: string | null;
          status?: Database["public"]["Enums"]["event_status"];
          tba_etag?: string | null;
          tba_last_live_synced_at?: string | null;
          tba_last_synced_at?: string | null;
          tba_live_matches_etag?: string | null;
          tba_live_sync_started_at?: string | null;
          tba_matches_etag?: string | null;
          tba_practice_matches_etag?: string | null;
          tba_team_remaps?: Json | null;
          tba_team_remaps_etag?: string | null;
          tba_teams_etag?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      form_definitions: {
        Row: {
          created_at: string;
          form_type: string;
          id: string;
          is_active: boolean;
          name: string;
          organization_id: string;
          schema_json: NonNullable<Json>;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          form_type?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          organization_id: string;
          schema_json: NonNullable<Json>;
          updated_at?: string;
          version: number;
        };
        Update: {
          created_at?: string;
          form_type?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          organization_id?: string;
          schema_json?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "form_definitions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      match_report_sources: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          match_key: string;
          organization_id: string;
          selected_entry_id: string | null;
          team_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          match_key: string;
          organization_id: string;
          selected_entry_id?: string | null;
          team_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          match_key?: string;
          organization_id?: string;
          selected_entry_id?: string | null;
          team_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_report_sources_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_report_sources_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_report_sources_selected_entry_id_fkey";
            columns: ["selected_entry_id"];
            isOneToOne: false;
            referencedRelation: "scouting_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_report_sources_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      match_submissions: {
        Row: {
          assignment_id: string;
          created_at: string;
          event_id: string;
          form_version: number;
          id: string;
          match_id: string;
          payload: NonNullable<Json>;
          revision: number;
          scout_user_id: string;
          status: Database["public"]["Enums"]["submission_status"];
          submitted_at: string | null;
          team_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          created_at?: string;
          event_id: string;
          form_version: number;
          id: string;
          match_id: string;
          payload?: NonNullable<Json>;
          revision?: number;
          scout_user_id: string;
          status?: Database["public"]["Enums"]["submission_status"];
          submitted_at?: string | null;
          team_id: string;
          updated_at?: string;
        };
        Update: {
          assignment_id?: string;
          created_at?: string;
          event_id?: string;
          form_version?: number;
          id?: string;
          match_id?: string;
          payload?: NonNullable<Json>;
          revision?: number;
          scout_user_id?: string;
          status?: Database["public"]["Enums"]["submission_status"];
          submitted_at?: string | null;
          team_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "match_submissions_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: true;
            referencedRelation: "scouting_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_submissions_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_submissions_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_submissions_scout_user_id_fkey";
            columns: ["scout_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "match_submissions_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      matches: {
        Row: {
          actual_at: string | null;
          blue_score: number | null;
          blue_teams: string[];
          created_at: string;
          event_id: string;
          id: string;
          match_number: number;
          match_type: Database["public"]["Enums"]["match_type"];
          red_score: number | null;
          red_teams: string[];
          scheduled_at: string | null;
          status: Database["public"]["Enums"]["match_status"];
          tba_match_key: string;
          tba_score_breakdown: NonNullable<Json>;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          actual_at?: string | null;
          blue_score?: number | null;
          blue_teams?: string[];
          created_at?: string;
          event_id: string;
          id?: string;
          match_number: number;
          match_type?: Database["public"]["Enums"]["match_type"];
          red_score?: number | null;
          red_teams?: string[];
          scheduled_at?: string | null;
          status?: Database["public"]["Enums"]["match_status"];
          tba_match_key: string;
          tba_score_breakdown?: NonNullable<Json>;
          updated_at?: string;
        };
        Update: {
          actual_at?: string | null;
          blue_score?: number | null;
          blue_teams?: string[];
          created_at?: string;
          event_id?: string;
          id?: string;
          match_number?: number;
          match_type?: Database["public"]["Enums"]["match_type"];
          red_score?: number | null;
          red_teams?: string[];
          scheduled_at?: string | null;
          status?: Database["public"]["Enums"]["match_status"];
          tba_match_key?: string;
          tba_score_breakdown?: NonNullable<Json>;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "matches_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
        ];
      };
      member_suspensions: {
        Row: {
          organization_id: string;
          previous_role: Database["public"]["Enums"]["organization_role"];
          reason: string;
          restored_at: string | null;
          suspended_at: string;
          suspended_by: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          organization_id: string;
          previous_role: Database["public"]["Enums"]["organization_role"];
          reason: string;
          restored_at?: string | null;
          suspended_at?: string;
          suspended_by?: string | null;
          user_id: string;
        };
        Update: {
          organization_id?: string;
          previous_role?: Database["public"]["Enums"]["organization_role"];
          reason?: string;
          restored_at?: string | null;
          suspended_at?: string;
          suspended_by?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "member_suspensions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_suspensions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      mobile_device_keys: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          organization_id: string;
          public_key: string;
          revoked_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id: string;
          name: string;
          organization_id: string;
          public_key: string;
          revoked_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          public_key?: string;
          revoked_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mobile_device_keys_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          created_at: string;
          organization_id: string;
          role: Database["public"]["Enums"]["organization_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          role: Database["public"]["Enums"]["organization_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          role?: Database["public"]["Enums"]["organization_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      picklist_categories: {
        Row: {
          color: string;
          created_at: string;
          created_by: string;
          id: string;
          name: string;
          organization_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string;
          created_at?: string;
          created_by: string;
          id?: string;
          name: string;
          organization_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "picklist_categories_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_categories_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      picklist_change_log: {
        Row: {
          action: string;
          actor_user_id: string | null;
          after_state: Json | null;
          before_state: Json | null;
          created_at: string;
          event_id: string;
          id: string;
          organization_id: string;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          event_id: string;
          id?: string;
          organization_id: string;
          team_id: string;
        };
        Update: {
          action?: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "picklist_change_log_actor_user_id_fkey";
            columns: ["actor_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_change_log_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_change_log_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_change_log_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      picklist_tags: {
        Row: {
          color: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          organization_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          color: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          organization_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          color?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          organization_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "picklist_tags_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_tags_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      picklist_view_restrictions: {
        Row: {
          created_at: string;
          organization_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          organization_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          organization_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "picklist_view_restrictions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "picklist_view_restrictions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pit_photos: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          organization_id: string;
          storage_path: string;
          team_id: string;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          organization_id: string;
          storage_path: string;
          team_id: string;
          uploaded_by: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          storage_path?: string;
          team_id?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pit_photos_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pit_photos_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pit_photos_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      prescout_assignments: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          organization_id: string;
          scout_user_id: string;
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          organization_id: string;
          scout_user_id: string;
          team_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          scout_user_id?: string;
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prescout_assignments_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescout_assignments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescout_assignments_scout_user_id_fkey";
            columns: ["scout_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "prescout_assignments_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          first_name: string | null;
          id: string;
          last_name: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name: string;
          first_name?: string | null;
          id: string;
          last_name?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          first_name?: string | null;
          id?: string;
          last_name?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      scout_assignment_roster_members: {
        Row: {
          created_at: string;
          roster_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          roster_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          roster_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scout_assignment_roster_members_roster_id_fkey";
            columns: ["roster_id"];
            isOneToOne: false;
            referencedRelation: "scout_assignment_rosters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scout_assignment_roster_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      scout_assignment_rosters: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          organization_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          organization_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          organization_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scout_assignment_rosters_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      scouting_assignments: {
        Row: {
          assignment_type: Database["public"]["Enums"]["assignment_type"];
          completed_at: string | null;
          created_at: string;
          id: string;
          match_id: string;
          scout_user_id: string;
          status: Database["public"]["Enums"]["assignment_status"];
          team_id: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_type: Database["public"]["Enums"]["assignment_type"];
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          match_id: string;
          scout_user_id: string;
          status?: Database["public"]["Enums"]["assignment_status"];
          team_id: string;
        };
        Update: {
          assignment_type?: Database["public"]["Enums"]["assignment_type"];
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          match_id?: string;
          scout_user_id?: string;
          status?: Database["public"]["Enums"]["assignment_status"];
          team_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scouting_assignments_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_assignments_scout_user_id_fkey";
            columns: ["scout_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_assignments_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      scouting_entries: {
        Row: {
          assignment_id: string | null;
          created_at: string;
          entry_type: string;
          event_id: string;
          form_version: number;
          id: string;
          last_edited_by: string | null;
          match_id: string | null;
          organization_id: string;
          payload: NonNullable<Json>;
          scout_user_id: string;
          status: Database["public"]["Enums"]["submission_status"];
          submitted_at: string | null;
          team_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assignment_id?: string | null;
          created_at?: string;
          entry_type: string;
          event_id: string;
          form_version: number;
          id?: string;
          last_edited_by?: string | null;
          match_id?: string | null;
          organization_id: string;
          payload?: NonNullable<Json>;
          scout_user_id: string;
          status?: Database["public"]["Enums"]["submission_status"];
          submitted_at?: string | null;
          team_id: string;
          updated_at?: string;
        };
        Update: {
          assignment_id?: string | null;
          created_at?: string;
          entry_type?: string;
          event_id?: string;
          form_version?: number;
          id?: string;
          last_edited_by?: string | null;
          match_id?: string | null;
          organization_id?: string;
          payload?: NonNullable<Json>;
          scout_user_id?: string;
          status?: Database["public"]["Enums"]["submission_status"];
          submitted_at?: string | null;
          team_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "scouting_entries_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: false;
            referencedRelation: "scouting_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_last_edited_by_fkey";
            columns: ["last_edited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_scout_user_id_fkey";
            columns: ["scout_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "scouting_entries_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
        ];
      };
      shared_picklist_rankings: {
        Row: {
          category_id: string | null;
          created_at: string;
          created_by: string;
          event_id: string;
          id: string;
          note: string;
          organization_id: string;
          rank: number | null;
          selected: boolean;
          tag_ids: string[];
          team_id: string;
          updated_at: string;
          updated_by: string;
        };
        ComputedFields: never;
        Insert: {
          category_id?: string | null;
          created_at?: string;
          created_by: string;
          event_id: string;
          id?: string;
          note?: string;
          organization_id: string;
          rank?: number | null;
          selected?: boolean;
          tag_ids?: string[];
          team_id: string;
          updated_at?: string;
          updated_by: string;
        };
        Update: {
          category_id?: string | null;
          created_at?: string;
          created_by?: string;
          event_id?: string;
          id?: string;
          note?: string;
          organization_id?: string;
          rank?: number | null;
          selected?: boolean;
          tag_ids?: string[];
          team_id?: string;
          updated_at?: string;
          updated_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "shared_picklist_rankings_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "picklist_categories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shared_picklist_rankings_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shared_picklist_rankings_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shared_picklist_rankings_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shared_picklist_rankings_team_id_fkey";
            columns: ["team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "shared_picklist_rankings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      strategy_drawings: {
        Row: {
          created_at: string;
          event_id: string;
          id: string;
          organization_id: string;
          strokes: NonNullable<Json>;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_id: string;
          id?: string;
          organization_id: string;
          strokes?: NonNullable<Json>;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          event_id?: string;
          id?: string;
          organization_id?: string;
          strokes?: NonNullable<Json>;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "strategy_drawings_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "strategy_drawings_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "strategy_drawings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      submission_photos: {
        Row: {
          captured_at: string | null;
          created_at: string;
          id: string;
          storage_path: string;
          submission_id: string;
          uploaded_at: string;
        };
        ComputedFields: never;
        Insert: {
          captured_at?: string | null;
          created_at?: string;
          id?: string;
          storage_path: string;
          submission_id: string;
          uploaded_at?: string;
        };
        Update: {
          captured_at?: string | null;
          created_at?: string;
          id?: string;
          storage_path?: string;
          submission_id?: string;
          uploaded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "submission_photos_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "match_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      teams: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          organization_id: string;
          team_number: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          organization_id: string;
          team_number: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          organization_id?: string;
          team_number?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teams_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      can_manage_email_access: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      can_view_picklist: {
        Args: { target_organization: string };
        Returns: boolean;
      };
      mobile_activate_event: {
        Args: { target_event_id: string };
        Returns: string;
      };
      mobile_correct_manual_report: {
        Args: {
          caller_user_id: string;
          corrected_match_id: string;
          corrected_payload: Json;
          corrected_team_id: string;
          expected_updated_at: string;
          target_entry_id: string;
          target_event_id: string;
          target_organization_id: string;
        };
        Returns: Json;
      };
      mobile_delete_report: {
        Args: {
          caller_user_id: string;
          expected_updated_at: string;
          target_entry_id: string;
          target_event_id: string;
          target_organization_id: string;
        };
        Returns: Json;
      };
      mobile_set_member_suspension: {
        Args: {
          caller_user: string;
          restore_access: boolean;
          suspension_reason: string;
          target_organization: string;
          target_user: string;
        };
        Returns: Json;
      };
      reconcile_manual_match_reports: {
        Args: { p_event_id: string };
        Returns: number;
      };
      verify_live_sync_trigger: {
        Args: { candidate: string };
        Returns: boolean;
      };
    };
    Enums: {
      assignment_status: "pending" | "in_progress" | "complete" | "skipped";
      assignment_type: "objective" | "subjective" | "pit" | "strategist";
      event_status: "draft" | "upcoming" | "active" | "completed" | "archived";
      match_status: "scheduled" | "in_progress" | "complete" | "played" | "cancelled";
      match_type: "qualification" | "playoff" | "practice";
      organization_role: "admin" | "scout" | "strategist" | "master" | "developer" | "global_scout";
      submission_status: "draft" | "submitted" | "corrected" | "invalid";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      assignment_status: ["pending", "in_progress", "complete", "skipped"],
      assignment_type: ["objective", "subjective", "pit", "strategist"],
      event_status: ["draft", "upcoming", "active", "completed", "archived"],
      match_status: ["scheduled", "in_progress", "complete", "played", "cancelled"],
      match_type: ["qualification", "playoff", "practice"],
      organization_role: ["admin", "scout", "strategist", "master", "developer", "global_scout"],
      submission_status: ["draft", "submitted", "corrected", "invalid"],
    },
  },
} as const;
