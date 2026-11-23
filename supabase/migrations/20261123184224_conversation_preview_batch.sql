-- One scalar response avoids PostgREST row caps and one HTTP request per peer.
-- INVOKER retains direct-message RLS; identity always comes from Auth.
CREATE INDEX IF NOT EXISTS tercis_dm_pair_latest
 ON public.tercis_direct_messages(sender_id,recipient_id,created_at DESC,id DESC);

CREATE FUNCTION public.tercis_conversation_previews(p_peers uuid[])
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN
  RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501';
 END IF;
 IF p_peers IS NULL OR cardinality(p_peers)>200 OR array_position(p_peers,NULL) IS NOT NULL THEN
  RAISE EXCEPTION 'Invalid contact batch' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('peer_id',peer,'message',
  CASE WHEN tercis_messaging.can_contact(peer) THEN (
   SELECT to_jsonb(latest) FROM (
    SELECT candidates.* FROM (
     (SELECT m.* FROM public.tercis_direct_messages m
       WHERE m.sender_id=auth.uid() AND m.recipient_id=peer
       ORDER BY m.created_at DESC,m.id DESC LIMIT 1)
     UNION ALL
     (SELECT m.* FROM public.tercis_direct_messages m
       WHERE m.recipient_id=auth.uid() AND m.sender_id=peer
       ORDER BY m.created_at DESC,m.id DESC LIMIT 1)
    ) candidates ORDER BY candidates.created_at DESC,candidates.id DESC LIMIT 1
   ) latest
  ) ELSE NULL END) ORDER BY peer),'[]'::jsonb) INTO result
 FROM (SELECT DISTINCT unnest(p_peers) AS peer) peers;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.tercis_conversation_previews(uuid[]) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.tercis_conversation_previews(uuid[]) TO authenticated;
