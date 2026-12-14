import { ButtonLink, Card, Layout, Title } from '@/ui/kit'

export function NotFound() {
  return (
    <Layout>
      <Card>
        <Title sub="This page doesn't exist. It may have moved.">Page not found</Title>
        <ButtonLink to="/">Go to sign in</ButtonLink>
      </Card>
    </Layout>
  )
}
