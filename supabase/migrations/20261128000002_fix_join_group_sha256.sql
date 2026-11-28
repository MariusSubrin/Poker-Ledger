-- Migration : Correction de join_group_with_code (pgcrypto est dans le schéma extensions sur Supabase)
-- Utilisation de la fonction native pg_catalog.sha256(bytea) qui ne dépend d'aucun schéma d'extension.

CREATE OR REPLACE FUNCTION public.join_group_with_code(
    p_invite_code TEXT,
    p_nickname TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID;
    v_hash TEXT;
    v_invite RECORD;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentification requise pour rejoindre un groupe.' USING ERRCODE = '28000';
    END IF;

    -- Calcul du hash SHA-256 du code transmis (fonction native pg_catalog.sha256)
    v_hash := encode(digest(convert_to(upper(trim(p_invite_code)), 'UTF8'), 'sha256'), 'hex');

    -- Verrouillage de la ligne d'invitation contre les utilisations concurrentes (FOR UPDATE)
    SELECT * INTO v_invite
    FROM public.group_invitations
    WHERE token_hash = v_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Code d’invitation invalide.' USING ERRCODE = '22023';
    END IF;

    IF v_invite.revoked_at IS NOT NULL THEN
        RAISE EXCEPTION 'Cette invitation a été révoquée.' USING ERRCODE = '22023';
    END IF;

    IF v_invite.expires_at < timezone('utc'::text, now()) THEN
        RAISE EXCEPTION 'Cette invitation a expiré.' USING ERRCODE = '22023';
    END IF;

    IF v_invite.uses_count >= v_invite.max_uses THEN
        RAISE EXCEPTION 'Le nombre maximum d’utilisations pour ce code a été atteint.' USING ERRCODE = '22023';
    END IF;

    -- Vérifier si l'utilisateur est déjà membre
    IF EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_id = v_invite.group_id AND user_id = v_user_id
    ) THEN
        RAISE EXCEPTION 'Vous faites déjà partie de ce groupe.' USING ERRCODE = '23505';
    END IF;

    -- Incrémentation sécurisée
    UPDATE public.group_invitations
    SET uses_count = uses_count + 1
    WHERE id = v_invite.id;

    -- Enregistrement du nouveau membre
    INSERT INTO public.group_members (group_id, user_id, nickname, role, status)
    VALUES (v_invite.group_id, v_user_id, trim(p_nickname), 'member', 'active');

    RETURN v_invite.group_id;
END;
$$;
