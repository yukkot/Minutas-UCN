-- El repollo también es verdura de hojas (revisado por Anais). Sigue contando en "Verduras en general".
UPDATE categorias SET palabras = palabras || '{REPOLLO}'::TEXT[]
  WHERE nombre = 'Verduras de hojas' AND NOT ('REPOLLO' = ANY (palabras));
