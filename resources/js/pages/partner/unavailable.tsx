import { Head, Link } from '@inertiajs/react';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, HelpCircle } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

interface Props {
    organizationName?: string | null;
    organizationStatus: string;
}

export default function PartnerUnavailable({ organizationName, organizationStatus }: Props) {
    const { t } = useTranslation();

    return (
        <>
            <Head title={t('partner_portal.unavailable_title')} />

            <div className="mx-auto max-w-xl p-6">
                <Card className="border-amber-300">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <AlertTriangle className="h-5 w-5 text-amber-600" />
                            {t('partner_portal.unavailable_heading')}
                        </CardTitle>
                        <CardDescription>
                            {organizationName ? `${organizationName} — ` : ''}
                            {t('partner_portal.unavailable_status', { status: organizationStatus })}
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm text-muted-foreground">
                        <p>
                            {organizationStatus === 'unassigned'
                                ? t('partner_portal.unavailable_unassigned')
                                : t('partner_portal.unavailable_paused')}
                        </p>
                        <Button variant="outline" asChild className="gap-1.5">
                            <Link href="/support">
                                <HelpCircle className="h-4 w-4" />
                                {t('partner_portal.contact_support')}
                            </Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </>
    );
}

