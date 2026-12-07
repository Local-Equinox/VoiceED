import styles from '@/app/admin/admin.module.css';

export default function ReviewFields({ fields }) {
  return (
    <dl className={styles.reviewFields}>
      {Object.entries(fields).map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value || 'Not supplied'}</dd>
        </div>
      ))}
    </dl>
  );
}
